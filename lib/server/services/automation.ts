import "server-only"

import { and, eq, inArray, sql } from "drizzle-orm"

import { isOpenAt } from "@/lib/shared/business-hours"
import { CONVERSATION_STATUSES, PRIORITIES, type ConversationStatus, type Priority } from "@/lib/shared/types"

import { db, schema } from "../db"
import { loadWorkspace } from "./context"
import { postMessage, setConversationLabels, updateConversation, type Actor } from "./conversations"
import type { AutomationTrigger } from "./effects"
import type { Action, Condition } from "@/lib/shared/automation"

export type { Action, Condition }

interface Facts {
  [key: string]: string | string[] | null
}

function test(condition: Condition, facts: Facts) {
  const raw = facts[condition.attribute]
  const values = condition.values.map((value) => value.toLowerCase())
  const list = (Array.isArray(raw) ? raw : raw == null || raw === "" ? [] : [raw]).map((value) => value.toLowerCase())
  switch (condition.operator) {
    case "is_present":
      return list.length > 0
    case "is_not_present":
      return list.length === 0
    case "equal_to":
      return list.some((value) => values.includes(value))
    case "not_equal_to":
      return !list.some((value) => values.includes(value))
    case "contains":
      return list.some((value) => values.some((needle) => needle && value.includes(needle)))
    case "does_not_contain":
      return !list.some((value) => values.some((needle) => needle && value.includes(needle)))
    case "starts_with":
      return list.some((value) => values.some((needle) => value.startsWith(needle)))
    default:
      return false
  }
}

export function evaluate(conditions: Condition[], facts: Facts) {
  if (!conditions.length) return true
  let result = test(conditions[0], facts)
  for (const condition of conditions.slice(1)) {
    result = condition.join === "or" ? result || test(condition, facts) : result && test(condition, facts)
  }
  return result
}

async function factsFor(trigger: AutomationTrigger): Promise<Facts | null> {
  const [row] = await db
    .select({ conversation: schema.conversations, contact: schema.contacts, inbox: schema.inboxes })
    .from(schema.conversations)
    .innerJoin(schema.contacts, eq(schema.contacts.id, schema.conversations.contactId))
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.conversations.inboxId))
    .where(eq(schema.conversations.id, trigger.conversationId))
  if (!row) return null
  const labels = await db
    .select({ name: schema.labels.name, id: schema.labels.id })
    .from(schema.conversationLabels)
    .innerJoin(schema.labels, eq(schema.labels.id, schema.conversationLabels.labelId))
    .where(eq(schema.conversationLabels.conversationId, row.conversation.id))
  const [message] = trigger.messageId
    ? await db.select().from(schema.messages).where(eq(schema.messages.id, trigger.messageId))
    : []
  const workspace = await loadWorkspace(trigger.workspaceId)
  return {
    message_content: message?.body ?? null,
    message_type: message?.type ?? null,
    subject: row.conversation.subject,
    status: row.conversation.status,
    priority: row.conversation.priority,
    inbox_id: row.conversation.inboxId,
    channel: row.inbox.channel,
    team_id: row.conversation.teamId,
    assignee_id: row.conversation.assigneeId,
    labels: [...labels.map((label) => label.id), ...labels.map((label) => label.name)],
    contact_email: row.contact.email,
    contact_phone: row.contact.phone,
    contact_name: row.contact.name,
    business_hours: isOpenAt(new Date(), workspace.settings.businessHours, workspace.timezone) ? "open" : "closed",
  }
}

/** Carries out one action on a conversation. Shared by automation rules and macros. */
export async function performAction(action: Action, trigger: Pick<AutomationTrigger, "workspaceId" | "conversationId">, actor: Actor) {
  const base = { workspaceId: trigger.workspaceId, conversationId: trigger.conversationId, actor }
  const [first] = action.params
  switch (action.type) {
    case "assign_agent":
      return updateConversation({ ...base, patch: { assigneeId: first && first !== "none" ? first : null } })
    case "assign_team":
      return updateConversation({ ...base, patch: { teamId: first && first !== "none" ? first : null } })
    case "change_status":
      // "Snoozed" with no time snoozes until the customer replies; "Snooze for (hours)" sets a time.
      if ((CONVERSATION_STATUSES as readonly string[]).includes(first)) return updateConversation({ ...base, patch: { status: first as ConversationStatus } })
      return
    case "change_priority":
      if ((PRIORITIES as readonly string[]).includes(first)) return updateConversation({ ...base, patch: { priority: first as Priority } })
      return
    case "snooze": {
      const hours = Math.min(Math.max(Number(first) || 24, 1), 24 * 30)
      return updateConversation({ ...base, patch: { status: "snoozed", snoozedUntil: new Date(Date.now() + hours * 3_600_000).toISOString() } })
    }
    case "mute":
      return updateConversation({ ...base, patch: { muted: true } })
    case "apply_sla":
      return updateConversation({ ...base, patch: { slaPolicyId: first || null } })
    case "send_message":
      if (first?.trim()) await postMessage({ ...base, body: first })
      return
    case "add_note":
      if (first?.trim()) await postMessage({ ...base, body: first, note: true })
      return
    case "add_label":
    case "remove_label": {
      const current = await db
        .select({ id: schema.conversationLabels.labelId })
        .from(schema.conversationLabels)
        .where(eq(schema.conversationLabels.conversationId, trigger.conversationId))
      const ids = new Set(current.map((row) => row.id))
      for (const id of action.params) {
        if (action.type === "add_label") ids.add(id)
        else ids.delete(id)
      }
      return setConversationLabels({ ...base, labelIds: [...ids] })
    }
  }
}

export async function runAutomations(trigger: AutomationTrigger) {
  if (trigger.fromAutomation) return
  const rules = await db
    .select()
    .from(schema.automationRules)
    .where(
      and(
        eq(schema.automationRules.workspaceId, trigger.workspaceId),
        eq(schema.automationRules.event, trigger.event),
        eq(schema.automationRules.enabled, true)
      )
    )
    .orderBy(schema.automationRules.createdAt)
  if (!rules.length) return
  const facts = await factsFor(trigger)
  if (!facts) return

  // Automatic replies (away messages, surveys) never trigger rules about messages.
  if (trigger.messageId) {
    const [message] = await db.select({ attributes: schema.messages.attributes, type: schema.messages.type }).from(schema.messages).where(eq(schema.messages.id, trigger.messageId))
    if (message?.attributes.automated || message?.type === "activity") return
  }

  const matched: string[] = []
  for (const rule of rules) {
    if (!evaluate(rule.conditions as Condition[], facts)) continue
    matched.push(rule.id)
    const actor: Actor = { kind: "system", name: `Automation “${rule.name}”`, automationRuleId: rule.id }
    for (const action of rule.actions as Action[]) {
      try {
        await performAction(action, trigger, actor)
      } catch (error) {
        console.error(`[automation] rule ${rule.id} action ${action.type} failed:`, error instanceof Error ? error.message : error)
      }
    }
  }
  if (matched.length) {
    await db
      .update(schema.automationRules)
      .set({ runCount: sql`${schema.automationRules.runCount} + 1`, lastRunAt: new Date() })
      .where(inArray(schema.automationRules.id, matched))
  }
}
