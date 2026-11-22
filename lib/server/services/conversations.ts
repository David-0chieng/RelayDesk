import "server-only"

import { and, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { isOpenAt } from "@/lib/shared/business-hours"
import type { MessageDTO } from "@/lib/shared/dto"
import type { Channel, ConversationStatus, Priority } from "@/lib/shared/types"

import { badRequest, notFound } from "../api"
import { db, schema, type Tx } from "../db"
import { publish, type EventInput } from "../realtime/publish"
import { storeFile } from "../storage"
import { pickAssignee } from "./assignment"
import { loadMembers, loadWorkspace, type MemberRow, type WorkspaceInfo } from "./context"
import { Effects } from "./effects"
import { notify } from "./notifications"
import { recordReplyMetrics, recordResolution } from "./reports"
import { conversationListItemDTO, messageDTO, previewOf, replyWindow, widgetMessageDTO } from "./serialize"
import { nextResponseDue, slaFieldsFor } from "./sla"
import { contactHookPayload } from "./webhooks"

type ConversationRow = typeof schema.conversations.$inferSelect
type InboxRow = typeof schema.inboxes.$inferSelect
type MessageRow = typeof schema.messages.$inferSelect
type FileRow = typeof schema.files.$inferSelect

export type Actor =
  | { kind: "user"; member: MemberRow }
  /** Automations and RelayDesk itself; `viaApi` is an API key, whose replies count as the team answering. */
  | { kind: "system"; name: string; automationRuleId?: string; viaApi?: boolean }

const actorName = (actor: Actor) => (actor.kind === "user" ? actor.member.name : actor.name)
const actorUser = (actor: Actor) => (actor.kind === "user" ? actor.member : null)
const fromAutomation = (actor: Actor) => actor.kind === "system" && Boolean(actor.automationRuleId)

/* ───────────────────────────── Shared helpers ───────────────────────────── */

export const MENTION_PATTERN = /@\[([^\]\n]{1,80})\]\(mention:([0-9a-f-]{36})\)/g
/** "Hi @[Brian Kiprop](mention:…)" → "Hi @Brian Kiprop" for previews and emails. */
export const plainMentions = (text: string) => text.replace(MENTION_PATTERN, "@$1")

async function lockConversation(tx: Tx, workspaceId: string, conversationId: string) {
  const [row] = await tx
    .select()
    .from(schema.conversations)
    .where(and(eq(schema.conversations.id, conversationId), eq(schema.conversations.workspaceId, workspaceId)))
    .for("update")
  if (!row) throw notFound("That conversation")
  return row
}

async function inboxFor(tx: Tx, inboxId: string) {
  const [inbox] = await tx.select().from(schema.inboxes).where(eq(schema.inboxes.id, inboxId)).limit(1)
  if (!inbox) throw notFound("That inbox")
  return inbox
}

export async function labelIdsFor(tx: Tx, conversationIds: string[]) {
  const map = new Map<string, string[]>()
  if (!conversationIds.length) return map
  const rows = await tx
    .select()
    .from(schema.conversationLabels)
    .where(inArray(schema.conversationLabels.conversationId, conversationIds))
  for (const row of rows) map.set(row.conversationId, [...(map.get(row.conversationId) ?? []), row.labelId])
  return map
}

async function listItemEvent(tx: Tx, conversation: ConversationRow, channel: Channel, type = "conversation.updated"): Promise<EventInput> {
  const [contact] = await tx
    .select({
      id: schema.contacts.id,
      name: schema.contacts.name,
      email: schema.contacts.email,
      phone: schema.contacts.phone,
      avatarUrl: schema.contacts.avatarUrl,
    })
    .from(schema.contacts)
    .where(eq(schema.contacts.id, conversation.contactId))
  const labels = (await labelIdsFor(tx, [conversation.id])).get(conversation.id) ?? []
  return {
    audience: "agents",
    type,
    inboxId: conversation.inboxId,
    payload: conversationListItemDTO(conversation, contact, channel, labels) as unknown as Record<string, unknown>,
  }
}

async function filesFor(tx: Tx, messageIds: string[]) {
  const map = new Map<string, FileRow[]>()
  if (!messageIds.length) return map
  const rows = await tx.select().from(schema.files).where(inArray(schema.files.messageId, messageIds))
  for (const row of rows) map.set(row.messageId!, [...(map.get(row.messageId!) ?? []), row])
  return map
}

/** Events for a new or changed message: full detail for agents, a safe subset for the customer. */
async function messageEvents(
  tx: Tx,
  conversation: ConversationRow,
  message: MessageRow,
  members: MemberRow[],
  type: "message.created" | "message.updated"
): Promise<EventInput[]> {
  const files = (await filesFor(tx, [message.id])).get(message.id) ?? []
  const [contact] = await tx.select().from(schema.contacts).where(eq(schema.contacts.id, conversation.contactId))
  const agents = new Map(members.map((member) => [member.id, member]))
  const events: EventInput[] = [
    {
      audience: "agents",
      type,
      inboxId: conversation.inboxId,
      payload: messageDTO(message, files, { agents, contact }) as unknown as Record<string, unknown>,
    },
  ]
  const forVisitor = widgetMessageDTO(message, files, agents)
  if (forVisitor && conversation.contactIdentityId) {
    const [inbox] = await tx.select({ channel: schema.inboxes.channel }).from(schema.inboxes).where(eq(schema.inboxes.id, conversation.inboxId))
    if (inbox?.channel === "widget") {
      events.push({
        audience: `visitor:${conversation.contactIdentityId}`,
        type,
        payload: { conversationId: conversation.id, message: forVisitor },
      })
    }
  }
  return events
}

async function insertActivity(tx: Tx, conversation: ConversationRow, text: string, actor: Actor) {
  const [message] = await tx
    .insert(schema.messages)
    .values({
      workspaceId: conversation.workspaceId,
      conversationId: conversation.id,
      type: "activity",
      senderType: "system",
      senderId: null,
      body: text,
      attributes: actor.kind === "user" ? { actorId: actor.member.id } : { automationRuleId: actor.automationRuleId ?? null },
      // Postgres now() is the transaction's start; the clock keeps activity after the message that caused it.
      createdAt: new Date(),
    })
    .returning()
  return message
}

/** Adds one line to a conversation's activity log, like "Ama ran the macro “Refund approved”". */
export async function recordActivity(input: { workspaceId: string; conversationId: string; actor: Actor; text: string }) {
  await db.transaction(async (tx) => {
    const conversation = await lockConversation(tx, input.workspaceId, input.conversationId)
    const members = await loadMembers(input.workspaceId, tx)
    const activity = await insertActivity(tx, conversation, input.text, input.actor)
    await publish(tx, input.workspaceId, await messageEvents(tx, conversation, activity, members, "message.created"))
  })
}

const PRIORITY_LABEL: Record<Priority, string> = { none: "no priority", low: "Low", medium: "Medium", high: "High", urgent: "Urgent" }

function formatInZone(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
}

/* ───────────────────────────── Contacts & identities ───────────────────────────── */

export interface ContactHints {
  name?: string | null
  email?: string | null
  phone?: string | null
  avatarUrl?: string | null
  location?: string | null
  /** The website's own id for a verified visitor: links them to the customer with that id. */
  identifier?: string | null
}

/** Finds the contact behind a channel identity, creating (or linking by email/phone) as needed. */
export async function resolveIdentity(tx: Tx, input: { workspaceId: string; inbox: InboxRow; sourceId: string; hints: ContactHints }) {
  const [existing] = await tx
    .select({ identity: schema.contactIdentities, contact: schema.contacts })
    .from(schema.contactIdentities)
    .innerJoin(schema.contacts, eq(schema.contacts.id, schema.contactIdentities.contactId))
    .where(and(eq(schema.contactIdentities.inboxId, input.inbox.id), eq(schema.contactIdentities.sourceId, input.sourceId)))
    .limit(1)

  const email = input.hints.email?.trim().toLowerCase() || null
  const phone = input.hints.phone?.trim() || null

  if (existing) {
    // Fill in details we didn't have before; never overwrite what an agent entered.
    const patch: Partial<typeof schema.contacts.$inferInsert> = { lastActivityAt: new Date() }
    if (!existing.contact.name && input.hints.name) patch.name = input.hints.name.trim().slice(0, 120)
    if (!existing.contact.email && email) patch.email = email
    if (!existing.contact.phone && phone) patch.phone = phone
    if (input.hints.avatarUrl && input.hints.avatarUrl !== existing.contact.avatarUrl) patch.avatarUrl = input.hints.avatarUrl
    const [contact] = await tx.update(schema.contacts).set(patch).where(eq(schema.contacts.id, existing.contact.id)).returning()
    return { identity: existing.identity, contact, isNewContact: false }
  }

  let contact: typeof schema.contacts.$inferSelect | undefined
  const identifier = input.hints.identifier?.trim().slice(0, 120) || null
  if (identifier) {
    ;[contact] = await tx
      .select()
      .from(schema.contacts)
      .where(and(eq(schema.contacts.workspaceId, input.workspaceId), eq(schema.contacts.identifier, identifier)))
      .limit(1)
  } else if ((email || phone) && input.inbox.channel !== "widget") {
    // Email and phone are verified by the channel itself everywhere except the website widget, where
    // a visitor can type anyone's address. Widget visitors get their own contact; agents can merge.
    ;[contact] = await tx
      .select()
      .from(schema.contacts)
      .where(
        and(
          eq(schema.contacts.workspaceId, input.workspaceId),
          email ? sql`lower(${schema.contacts.email}) = ${email}` : eq(schema.contacts.phone, phone!)
        )
      )
      .orderBy(schema.contacts.createdAt)
      .limit(1)
  }
  let isNewContact = !contact
  if (!contact) {
    ;[contact] = await tx
      .insert(schema.contacts)
      .values({
        workspaceId: input.workspaceId,
        name: input.hints.name?.trim().slice(0, 120) ?? "",
        email,
        phone,
        identifier,
        avatarUrl: input.hints.avatarUrl ?? null,
        location: input.hints.location ?? "",
        lastActivityAt: new Date(),
      })
      .onConflictDoNothing()
      .returning()
    if (!contact && identifier) {
      // Someone else just created the customer with this id; use theirs.
      ;[contact] = await tx
        .select()
        .from(schema.contacts)
        .where(and(eq(schema.contacts.workspaceId, input.workspaceId), eq(schema.contacts.identifier, identifier)))
      isNewContact = false
    }
    if (!contact) throw new Error("Couldn't create the contact")
  }
  const [identity] = await tx
    .insert(schema.contactIdentities)
    .values({ workspaceId: input.workspaceId, contactId: contact.id, inboxId: input.inbox.id, sourceId: input.sourceId })
    .onConflictDoNothing()
    .returning()
  if (!identity) {
    // Another request (say, a second webhook for the same new sender) created it first and has
    // committed. Use their identity and contact, and drop the contact we made for nothing.
    const [raced] = await tx
      .select()
      .from(schema.contactIdentities)
      .where(and(eq(schema.contactIdentities.inboxId, input.inbox.id), eq(schema.contactIdentities.sourceId, input.sourceId)))
    if (isNewContact) await tx.delete(schema.contacts).where(eq(schema.contacts.id, contact.id))
    const [owner] = await tx.select().from(schema.contacts).where(eq(schema.contacts.id, raced.contactId))
    return { identity: raced, contact: owner, isNewContact: false }
  }
  return { identity, contact, isNewContact }
}

/* ───────────────────────────── New conversations ───────────────────────────── */

async function createConversation(
  tx: Tx,
  input: {
    workspace: WorkspaceInfo
    inbox: InboxRow
    contactId: string
    identityId: string | null
    subject: string
    meta: Record<string, unknown>
    status?: ConversationStatus
    at: Date
  }
) {
  const [{ number }] = await tx
    .update(schema.workspaces)
    .set({ conversationSeq: sql`${schema.workspaces.conversationSeq} + 1` })
    .where(eq(schema.workspaces.id, input.workspace.id))
    .returning({ number: schema.workspaces.conversationSeq })

  const sla = await slaFieldsFor(tx, input.workspace, input.workspace.settings.defaultSlaPolicyId, input.at)
  const [conversation] = await tx
    .insert(schema.conversations)
    .values({
      workspaceId: input.workspace.id,
      number,
      inboxId: input.inbox.id,
      contactId: input.contactId,
      contactIdentityId: input.identityId,
      subject: input.subject.slice(0, 250),
      status: input.status ?? "open",
      teamId: input.inbox.teamId,
      waitingSince: input.at,
      lastMessageAt: input.at,
      meta: input.meta,
      createdAt: input.at,
      ...sla,
    })
    .returning()
  return conversation
}

/** Gives an unassigned conversation to the next online agent, if auto-assignment is on. */
async function autoAssign(tx: Tx, workspace: WorkspaceInfo, inbox: InboxRow, conversation: ConversationRow, members: MemberRow[]) {
  if (conversation.assigneeId || conversation.status !== "open") return conversation
  if (!workspace.settings.autoAssign.enabled || !inbox.autoAssign) return conversation
  const chosen = await pickAssignee(tx, {
    workspaceId: workspace.id,
    inboxId: inbox.id,
    teamId: conversation.teamId,
    maxOpenPerAgent: workspace.settings.autoAssign.maxOpenPerAgent,
    members,
  })
  if (!chosen) return conversation
  const [updated] = await tx
    .update(schema.conversations)
    .set({ assigneeId: chosen.id })
    .where(eq(schema.conversations.id, conversation.id))
    .returning()
  return updated
}

/* ───────────────────────────── Incoming messages ───────────────────────────── */

export interface IncomingInput {
  workspaceId: string
  inbox: InboxRow
  /** The sender's id on the channel: visitor id, email address, WhatsApp id, PSID, IGSID. */
  sourceId: string
  contact: ContactHints
  body: string
  html?: string | null
  attributes?: Record<string, unknown>
  /** The channel's message id, used to ignore duplicates (webhooks are delivered at least once). */
  externalId?: string | null
  attachments?: { data: Buffer; fileName: string; contentType: string }[]
  /** Already uploaded files (website widget). */
  fileIds?: string[]
  /** Continue this conversation if it belongs to the sender (email threading, widget). */
  conversationId?: string | null
  /** "thread": reuse the sender's latest unresolved conversation; "new": always start one. */
  mode?: "thread" | "new"
  subject?: string
  meta?: Record<string, unknown>
  at?: Date
}

export interface IncomingResult {
  conversationId: string
  messageId: string
  contactId: string
  duplicate: boolean
}

export async function ingestIncoming(input: IncomingInput): Promise<IncomingResult> {
  const effects = new Effects()
  const result = await db.transaction(async (tx) => {
    if (input.externalId) {
      const [dupe] = await tx
        .select({ id: schema.messages.id, conversationId: schema.messages.conversationId })
        .from(schema.messages)
        .where(and(eq(schema.messages.workspaceId, input.workspaceId), eq(schema.messages.externalId, input.externalId)))
        .limit(1)
      if (dupe) {
        const [conversation] = await tx
          .select({ contactId: schema.conversations.contactId })
          .from(schema.conversations)
          .where(eq(schema.conversations.id, dupe.conversationId))
        return { conversationId: dupe.conversationId, messageId: dupe.id, contactId: conversation.contactId, duplicate: true }
      }
    }

    const at = input.at ?? new Date()
    const workspace = await loadWorkspace(input.workspaceId, tx)
    const members = await loadMembers(input.workspaceId, tx)
    const { identity, contact, isNewContact } = await resolveIdentity(tx, {
      workspaceId: input.workspaceId,
      inbox: input.inbox,
      sourceId: input.sourceId,
      hints: input.contact,
    })
    if (isNewContact) effects.webhooks.push({ workspaceId: input.workspaceId, event: "contact_created", payload: contactHookPayload(contact) })

    let conversation: ConversationRow | undefined
    if (input.conversationId) {
      const [candidate] = await tx
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.id, input.conversationId),
            eq(schema.conversations.workspaceId, input.workspaceId),
            eq(schema.conversations.contactId, contact.id)
          )
        )
        .for("update")
      conversation = candidate
    }
    if (!conversation && input.mode !== "new") {
      const [latest] = await tx
        .select()
        .from(schema.conversations)
        .where(
          and(
            eq(schema.conversations.inboxId, input.inbox.id),
            eq(schema.conversations.contactId, contact.id),
            ne(schema.conversations.status, "resolved")
          )
        )
        .orderBy(desc(schema.conversations.lastMessageAt))
        .limit(1)
        .for("update")
      conversation = latest
    }

    const isNew = !conversation
    if (!conversation) {
      conversation = await createConversation(tx, {
        workspace,
        inbox: input.inbox,
        contactId: contact.id,
        identityId: identity.id,
        subject: input.subject ?? "",
        meta: input.meta ?? {},
        // Blocked contacts' messages are kept but never land in anyone's queue.
        status: contact.blocked ? "resolved" : "open",
        at,
      })
    }

    const [message] = await tx
      .insert(schema.messages)
      .values({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        type: "incoming",
        senderType: "contact",
        senderId: contact.id,
        body: input.body,
        html: input.html ?? null,
        attributes: input.attributes ?? {},
        externalId: input.externalId ?? null,
        status: "delivered",
        createdAt: at,
      })
      .returning()

    let attachmentCount = 0
    for (const attachment of input.attachments ?? []) {
      try {
        await storeFile(
          {
            workspaceId: input.workspaceId,
            data: attachment.data,
            fileName: attachment.fileName,
            contentType: attachment.contentType,
            messageId: message.id,
            uploadedByContactId: contact.id,
          },
          tx
        )
        attachmentCount++
      } catch (error) {
        console.error("[ingest] couldn't store attachment:", error instanceof Error ? error.message : error)
        await tx
          .update(schema.messages)
          .set({ attributes: { ...message.attributes, droppedAttachments: [...((message.attributes.droppedAttachments as string[]) ?? []), attachment.fileName] } })
          .where(eq(schema.messages.id, message.id))
      }
    }
    if (input.fileIds?.length) {
      const claimed = await tx
        .update(schema.files)
        .set({ messageId: message.id })
        .where(
          and(
            inArray(schema.files.id, input.fileIds),
            eq(schema.files.workspaceId, input.workspaceId),
            eq(schema.files.uploadedByContactId, contact.id),
            sql`${schema.files.messageId} is null`
          )
        )
        .returning({ id: schema.files.id })
      attachmentCount += claimed.length
    }

    const wasStatus = conversation.status
    const wasSnoozedUntil = conversation.snoozedUntil
    const reopen = !isNew && wasStatus !== "open" && !conversation.muted && !contact.blocked
    const waitingSince = conversation.waitingSince ?? at
    const nextDue = !conversation.waitingSince ? await nextResponseDue(tx, workspace, conversation, at) : conversation.nextResponseDueAt
    ;[conversation] = await tx
      .update(schema.conversations)
      .set({
        lastMessageAt: at,
        lastMessagePreview: previewOf(input.body, attachmentCount),
        lastIncomingAt: at,
        unreadCount: sql`${schema.conversations.unreadCount} + 1`,
        waitingSince,
        nextResponseDueAt: nextDue,
        ...(reopen ? { status: "open" as const, snoozedUntil: null } : {}),
      })
      .where(eq(schema.conversations.id, conversation.id))
      .returning()

    const events: EventInput[] = []
    if (reopen) {
      const activity = await insertActivity(
        tx,
        conversation,
        wasStatus === "snoozed" ? "Snooze ended early because the customer replied" : "Reopened because the customer replied",
        { kind: "system", name: "RelayDesk" }
      )
      events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
      effects.webhooks.push({
        workspaceId: input.workspaceId,
        event: "conversation_updated",
        payload: { conversationId: conversation.id, conversationNumber: conversation.number, changes: wasSnoozedUntil ? ["status", "snoozedUntil"] : ["status"] },
      })
    }

    if ((isNew || reopen) && !contact.blocked) {
      const assignedBefore = conversation.assigneeId
      conversation = await autoAssign(tx, workspace, input.inbox, conversation, members)
      if (conversation.assigneeId && conversation.assigneeId !== assignedBefore) {
        const assignee = members.find((member) => member.id === conversation!.assigneeId)
        const activity = await insertActivity(tx, conversation, `Assigned to ${assignee?.name ?? "a teammate"} automatically`, { kind: "system", name: "RelayDesk" })
        events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
      }
    }

    // Away message: once per conversation per 12 hours, only when the team is closed.
    const awayDue =
      workspace.settings.awayMessage.enabled &&
      workspace.settings.businessHours.enabled &&
      !contact.blocked &&
      !isOpenAt(at, workspace.settings.businessHours, workspace.timezone) &&
      Date.now() - Number(conversation.meta.awayMessageAt ?? 0) > 12 * 3_600_000
    // Greeting: once, on a brand-new conversation, when the team is open.
    const greetingDue = isNew && !awayDue && workspace.settings.greeting.enabled && !contact.blocked

    events.push(...(await messageEvents(tx, conversation, message, members, "message.created")))
    events.push(await listItemEvent(tx, conversation, input.inbox.channel, isNew ? "conversation.created" : "conversation.updated"))

    if (!contact.blocked && !conversation.muted) {
      const conversationRef = { id: conversation.id, number: conversation.number, inboxId: conversation.inboxId }
      const name = contact.name || contact.email || contact.phone || "A visitor"
      if (isNew) {
        const inboxMembers = await tx
          .select({ userId: schema.inboxMembers.userId })
          .from(schema.inboxMembers)
          .where(eq(schema.inboxMembers.inboxId, input.inbox.id))
        await notify(tx, {
          workspaceId: input.workspaceId,
          members,
          recipientIds: conversation.assigneeId ? [conversation.assigneeId] : inboxMembers.map((row) => row.userId),
          type: conversation.assigneeId ? "assigned" : "new_conversation",
          conversation: conversationRef,
          actor: null,
          title: conversation.assigneeId ? `New conversation from ${name} assigned to you` : `New conversation from ${name}`,
          body: previewOf(input.body, attachmentCount),
        })
      } else if (conversation.assigneeId) {
        await notify(tx, {
          workspaceId: input.workspaceId,
          members,
          recipientIds: [conversation.assigneeId],
          type: "new_message",
          conversation: conversationRef,
          actor: null,
          title: `${name} replied`,
          body: previewOf(input.body, attachmentCount),
        })
      }
    }

    if (awayDue || greetingDue) {
      const text = awayDue ? workspace.settings.awayMessage.text : workspace.settings.greeting.text
      const auto = await insertAutomatedReply(tx, conversation, input.inbox.channel, text, members, events)
      effects.deliver.push({ messageId: auto.id, channel: input.inbox.channel })
      if (awayDue) {
        await tx
          .update(schema.conversations)
          .set({ meta: { ...conversation.meta, awayMessageAt: Date.now() } })
          .where(eq(schema.conversations.id, conversation.id))
      }
    }

    await publish(tx, input.workspaceId, events)

    effects.webhooks.push({
      workspaceId: input.workspaceId,
      event: "message_created",
      payload: { conversationId: conversation.id, conversationNumber: conversation.number, messageId: message.id, type: "incoming", body: input.body },
    })
    if (isNew) {
      effects.webhooks.push({
        workspaceId: input.workspaceId,
        event: "conversation_created",
        payload: { conversationId: conversation.id, conversationNumber: conversation.number, inboxId: input.inbox.id, contactId: contact.id },
      })
      effects.automations.push({ workspaceId: input.workspaceId, event: "conversation_created", conversationId: conversation.id, messageId: message.id })
    } else {
      effects.automations.push({ workspaceId: input.workspaceId, event: "message_created", conversationId: conversation.id, messageId: message.id })
    }

    return { conversationId: conversation.id, messageId: message.id, contactId: contact.id, duplicate: false }
  })
  effects.run()
  return result
}

/** An automatic message to the customer (away message, greeting, survey, automation). */
async function insertAutomatedReply(
  tx: Tx,
  conversation: ConversationRow,
  channel: Channel,
  text: string,
  members: MemberRow[],
  events: EventInput[],
  attributes: Record<string, unknown> = {}
) {
  const [message] = await tx
    .insert(schema.messages)
    .values({
      workspaceId: conversation.workspaceId,
      conversationId: conversation.id,
      type: "outgoing",
      senderType: "system",
      body: text,
      attributes: { automated: true, ...attributes },
      status: channel === "widget" ? "sent" : "pending",
    })
    .returning()
  await tx
    .update(schema.conversations)
    .set({ lastMessageAt: message.createdAt, lastMessagePreview: previewOf(text) })
    .where(eq(schema.conversations.id, conversation.id))
  events.push(...(await messageEvents(tx, conversation, message, members, "message.created")))
  return message
}

/* ───────────────────────────── Replies and notes ───────────────────────────── */

export interface PostMessageInput {
  workspaceId: string
  conversationId: string
  actor: Actor
  body: string
  note?: boolean
  fileIds?: string[]
  attributes?: Record<string, unknown>
  /** WhatsApp template, allowed outside the 24-hour window. */
  template?: { name: string; language: string; params: string[]; preview: string }
  /** Status to set in the same step ("Send and resolve"). */
  thenStatus?: ConversationStatus
}

export async function postMessage(input: PostMessageInput): Promise<MessageDTO> {
  const body = input.body.replace(/\s+$/, "")
  if (!body.trim() && !input.fileIds?.length && !input.template) throw badRequest("Write a message first.")
  if (body.length > 20_000) throw badRequest("That message is too long.")

  const effects = new Effects()
  const dto = await db.transaction(async (tx) => {
    const workspace = await loadWorkspace(input.workspaceId, tx)
    const members = await loadMembers(input.workspaceId, tx)
    let conversation = await lockConversation(tx, input.workspaceId, input.conversationId)
    const inbox = await inboxFor(tx, conversation.inboxId)
    const at = new Date()
    const isNote = Boolean(input.note)

    if (!isNote) {
      const window = replyWindow(conversation, inbox.channel, inbox.config, input.actor.kind === "user" ? "person" : "automatic")
      if (!window.open && !(input.template && window.templatesAllowed)) throw badRequest(window.reason ?? "This customer can't receive replies right now.")
      if (input.template && inbox.channel !== "whatsapp") throw badRequest("Templates are only for WhatsApp.")
    }

    const [message] = await tx
      .insert(schema.messages)
      .values({
        workspaceId: input.workspaceId,
        conversationId: conversation.id,
        type: isNote ? "note" : "outgoing",
        senderType: input.actor.kind === "user" ? "user" : "system",
        senderId: actorUser(input.actor)?.id ?? null,
        body: input.template ? input.template.preview : body,
        attributes: {
          ...(input.attributes ?? {}),
          ...(input.template ? { template: { name: input.template.name, language: input.template.language, params: input.template.params } } : {}),
          ...(input.actor.kind === "system" && !input.actor.viaApi ? { automated: true, automationRuleId: input.actor.automationRuleId ?? null } : {}),
        },
        status: isNote || inbox.channel === "widget" ? "sent" : "pending",
        createdAt: at,
      })
      .returning()

    let attachmentCount = 0
    if (input.fileIds?.length) {
      const uploader = actorUser(input.actor)
      const claimed = await tx
        .update(schema.files)
        .set({ messageId: message.id })
        .where(
          and(
            inArray(schema.files.id, input.fileIds),
            eq(schema.files.workspaceId, input.workspaceId),
            sql`${schema.files.messageId} is null`,
            uploader ? eq(schema.files.uploadedByUserId, uploader.id) : sql`true`
          )
        )
        .returning({ id: schema.files.id })
      attachmentCount = claimed.length
    }

    const events: EventInput[] = []
    const conversationRef = { id: conversation.id, number: conversation.number, inboxId: conversation.inboxId }

    if (isNote) {
      // @mentions notify the people mentioned (if they can see this inbox, or are admins).
      const mentioned = new Set<string>()
      for (const match of body.matchAll(MENTION_PATTERN)) mentioned.add(match[2])
      const author = actorUser(input.actor)
      if (author) mentioned.delete(author.id)
      const memberIds = new Set(members.map((member) => member.id))
      const valid = [...mentioned].filter((id) => memberIds.has(id))
      if (valid.length) {
        await tx.insert(schema.mentions).values(
          valid.map((userId) => ({ workspaceId: input.workspaceId, messageId: message.id, conversationId: conversation.id, userId }))
        )
        await notify(tx, {
          workspaceId: input.workspaceId,
          members,
          recipientIds: valid,
          type: "mention",
          conversation: conversationRef,
          actor: author,
          title: `${actorName(input.actor)} mentioned you in #${conversation.number}`,
          body: previewOf(plainMentions(body)),
        })
      }
    } else {
      const patch: Partial<ConversationRow> = {
        lastMessageAt: at,
        lastMessagePreview: previewOf(input.template ? input.template.preview : body, attachmentCount),
      }
      const replier = actorUser(input.actor)
      if (replier || (input.actor.kind === "system" && input.actor.viaApi)) {
        await recordReplyMetrics(tx, workspace, conversation, replier?.id ?? null, at)
        if (!conversation.firstReplyAt) patch.firstReplyAt = at
        patch.waitingSince = null
        patch.nextResponseDueAt = null
        if (replier && !conversation.assigneeId) {
          patch.assigneeId = replier.id
          const activity = await insertActivity(tx, conversation, `${replier.name} self-assigned this conversation`, input.actor)
          events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
        }
      }
      ;[conversation] = await tx.update(schema.conversations).set(patch).where(eq(schema.conversations.id, conversation.id)).returning()
      if (inbox.channel !== "widget") effects.deliver.push({ messageId: message.id, channel: inbox.channel })
    }

    events.push(...(await messageEvents(tx, conversation, message, members, "message.created")))
    events.push(await listItemEvent(tx, conversation, inbox.channel))
    await publish(tx, input.workspaceId, events)

    effects.webhooks.push({
      workspaceId: input.workspaceId,
      event: "message_created",
      payload: {
        conversationId: conversation.id,
        conversationNumber: conversation.number,
        messageId: message.id,
        type: message.type,
        body: plainMentions(message.body),
        senderId: message.senderId,
      },
    })
    if (!fromAutomation(input.actor)) {
      effects.automations.push({ workspaceId: input.workspaceId, event: "message_created", conversationId: conversation.id, messageId: message.id })
    }

    const files = (await filesFor(tx, [message.id])).get(message.id) ?? []
    const [contact] = await tx.select().from(schema.contacts).where(eq(schema.contacts.id, conversation.contactId))
    return messageDTO(message, files, { agents: new Map(members.map((member) => [member.id, member])), contact })
  })
  effects.run()

  if (input.thenStatus) {
    await updateConversation({
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      actor: input.actor,
      patch: { status: input.thenStatus },
    })
  }
  return dto
}

/* ───────────────────────────── Conversations started by the team ───────────────────────────── */

/**
 * An agent writes first (email, or a WhatsApp template). Nobody is waiting on us, so there's no
 * first-response clock; the agent who starts it owns it.
 */
export async function startConversation(input: {
  workspaceId: string
  actor: Actor
  inbox: InboxRow
  to: { address: string; name?: string | null }
  subject: string
}): Promise<{ id: string; number: number }> {
  if (input.inbox.channel !== "email" && input.inbox.channel !== "whatsapp") throw badRequest("You can only start email and WhatsApp conversations.")
  if (!input.inbox.enabled) throw badRequest("This inbox is turned off.")
  const effects = new Effects()
  const result = await db.transaction(async (tx) => {
    const workspace = await loadWorkspace(input.workspaceId, tx)
    const members = await loadMembers(input.workspaceId, tx)
    const isEmail = input.inbox.channel === "email"
    const address = isEmail ? input.to.address.trim().toLowerCase() : input.to.address.replace(/[^\d]/g, "")
    if (isEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) : address.length < 8) {
      throw badRequest(isEmail ? "Enter a valid email address." : "Enter the phone number with its country code.", { to: "Check this address." })
    }
    const { identity, contact, isNewContact } = await resolveIdentity(tx, {
      workspaceId: input.workspaceId,
      inbox: input.inbox,
      sourceId: address,
      hints: { name: input.to.name ?? null, email: isEmail ? address : null, phone: isEmail ? null : `+${address}` },
    })
    if (contact.blocked) throw badRequest("This customer is blocked. Unblock them on their profile first.")
    if (isNewContact) effects.webhooks.push({ workspaceId: input.workspaceId, event: "contact_created", payload: contactHookPayload(contact) })
    const at = new Date()
    let conversation = await createConversation(tx, {
      workspace,
      inbox: input.inbox,
      contactId: contact.id,
      identityId: identity.id,
      subject: input.subject.trim(),
      meta: { outbound: true },
      at,
    })
    ;[conversation] = await tx
      .update(schema.conversations)
      .set({ waitingSince: null, firstReplyAt: at, firstResponseDueAt: null, nextResponseDueAt: null, assigneeId: actorUser(input.actor)?.id ?? null })
      .where(eq(schema.conversations.id, conversation.id))
      .returning()
    const activity = await insertActivity(tx, conversation, `${actorName(input.actor)} started this conversation`, input.actor)
    const events: EventInput[] = [
      ...(await messageEvents(tx, conversation, activity, members, "message.created")),
      await listItemEvent(tx, conversation, input.inbox.channel, "conversation.created"),
    ]
    await publish(tx, input.workspaceId, events)
    effects.webhooks.push({
      workspaceId: input.workspaceId,
      event: "conversation_created",
      payload: { conversationId: conversation.id, conversationNumber: conversation.number, inboxId: input.inbox.id, contactId: contact.id },
    })
    return { id: conversation.id, number: conversation.number }
  })
  effects.run()
  return result
}

/* ───────────────────────────── Conversation changes ───────────────────────────── */

/** What a conversation_updated webhook may list in `changes`; dates worked out from these stay internal. */
const WEBHOOK_CHANGE_KEYS = new Set(["status", "snoozedUntil", "priority", "assigneeId", "teamId", "muted", "slaPolicyId"])

export interface ConversationPatch {
  status?: ConversationStatus
  snoozedUntil?: string | null
  priority?: Priority
  assigneeId?: string | null
  teamId?: string | null
  muted?: boolean
  slaPolicyId?: string | null
}

export async function updateConversation(input: {
  workspaceId: string
  conversationId: string
  actor: Actor
  patch: ConversationPatch
  /** Replaces the generated status line in the activity log (e.g. "Snooze ended"). */
  statusActivity?: string
}) {
  const effects = new Effects()
  const result = await db.transaction(async (tx) => {
    const workspace = await loadWorkspace(input.workspaceId, tx)
    const members = await loadMembers(input.workspaceId, tx)
    const before = await lockConversation(tx, input.workspaceId, input.conversationId)
    const inbox = await inboxFor(tx, before.inboxId)
    const { patch, actor } = input
    const name = actorName(actor)
    const at = new Date()
    const changes: Partial<ConversationRow> = {}
    const activities: string[] = []

    if (patch.status && patch.status !== before.status) {
      changes.status = patch.status
      if (patch.status === "snoozed") {
        // No time means "until the customer replies": an incoming message reopens it.
        const until = patch.snoozedUntil ? new Date(patch.snoozedUntil) : null
        if (until && (Number.isNaN(until.getTime()) || until.getTime() < Date.now() + 60_000)) {
          throw badRequest("Pick a time in the future to snooze until.")
        }
        changes.snoozedUntil = until
        activities.push(until ? `${name} snoozed this until ${formatInZone(until, workspace.timezone)}` : `${name} snoozed this until the customer replies`)
      } else if (before.snoozedUntil) {
        changes.snoozedUntil = null
      }
      if (patch.status === "resolved") {
        changes.resolvedAt = at
        changes.waitingSince = null
        changes.nextResponseDueAt = null
        activities.push(actor.kind === "system" && !actor.automationRuleId && !actor.viaApi ? "Resolved automatically after no reply" : `${name} resolved this conversation`)
      }
      if (patch.status === "open") activities.push(`${name} reopened this conversation`)
      if (patch.status === "pending") activities.push(`${name} marked this as pending (waiting on the customer)`)
      if (input.statusActivity && activities.length) activities[activities.length - 1] = input.statusActivity
    } else if (patch.status === "snoozed" && patch.snoozedUntil) {
      const until = new Date(patch.snoozedUntil)
      if (!Number.isNaN(until.getTime()) && until.getTime() > Date.now() + 60_000) {
        changes.snoozedUntil = until
        activities.push(`${name} snoozed this until ${formatInZone(until, workspace.timezone)}`)
      }
    }

    if (patch.priority && patch.priority !== before.priority) {
      changes.priority = patch.priority
      activities.push(patch.priority === "none" ? `${name} removed the priority` : `${name} set the priority to ${PRIORITY_LABEL[patch.priority]}`)
    }

    let newAssignee: MemberRow | null = null
    if (patch.assigneeId !== undefined && patch.assigneeId !== before.assigneeId) {
      if (patch.assigneeId) {
        newAssignee = members.find((member) => member.id === patch.assigneeId) ?? null
        if (!newAssignee) throw badRequest("That person isn't in this workspace.")
        const [access] = await tx
          .select()
          .from(schema.inboxMembers)
          .where(and(eq(schema.inboxMembers.inboxId, inbox.id), eq(schema.inboxMembers.userId, newAssignee.id)))
        if (!access && newAssignee.role !== "admin") throw badRequest(`${newAssignee.name} doesn't have access to the ${inbox.name} inbox.`)
        activities.push(
          actor.kind === "user" && actor.member.id === newAssignee.id
            ? `${name} self-assigned this conversation`
            : `${name} assigned this to ${newAssignee.name}`
        )
      } else {
        activities.push(`${name} unassigned this conversation`)
      }
      changes.assigneeId = patch.assigneeId
    }

    if (patch.teamId !== undefined && patch.teamId !== before.teamId) {
      if (patch.teamId) {
        const [team] = await tx
          .select()
          .from(schema.teams)
          .where(and(eq(schema.teams.id, patch.teamId), eq(schema.teams.workspaceId, input.workspaceId)))
        if (!team) throw badRequest("That team doesn't exist.")
        activities.push(`${name} moved this to the ${team.name} team`)
      } else {
        activities.push(`${name} removed the team`)
      }
      changes.teamId = patch.teamId
    }

    if (patch.muted !== undefined && patch.muted !== before.muted) {
      changes.muted = patch.muted
      activities.push(patch.muted ? `${name} muted this conversation` : `${name} unmuted this conversation`)
    }

    if (patch.slaPolicyId !== undefined && patch.slaPolicyId !== before.slaPolicyId) {
      Object.assign(changes, await slaFieldsFor(tx, workspace, patch.slaPolicyId, before.createdAt))
      changes.slaBreachNotifiedAt = null
      activities.push(patch.slaPolicyId ? `${name} applied an SLA policy` : `${name} removed the SLA policy`)
    }

    if (!Object.keys(changes).length) return { conversation: before, changed: false }

    let conversation = (await tx.update(schema.conversations).set(changes).where(eq(schema.conversations.id, before.id)).returning())[0]
    const events: EventInput[] = []
    for (const text of activities) {
      const activity = await insertActivity(tx, conversation, text, actor)
      events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
    }

    const visitorAudience = inbox.channel === "widget" && conversation.contactIdentityId ? (`visitor:${conversation.contactIdentityId}` as const) : null
    if (changes.status === "resolved") {
      await recordResolution(tx, workspace, conversation, at)
      if (workspace.settings.csat.enabled && !conversation.csatSentAt && conversation.firstReplyAt) effects.csat.push(conversation.id)
      effects.automations.push({
        workspaceId: input.workspaceId,
        event: "conversation_resolved",
        conversationId: conversation.id,
        fromAutomation: fromAutomation(actor),
      })
    }
    if (changes.status && visitorAudience) {
      events.push({ audience: visitorAudience, type: "conversation.status", payload: { conversationId: conversation.id, status: changes.status } })
    }

    // Reopened or re-teamed without anyone on it: let auto-assignment pick someone.
    if (!conversation.assigneeId && (changes.status === "open" || changes.teamId) && patch.assigneeId === undefined) {
      conversation = await autoAssign(tx, workspace, inbox, conversation, members)
      if (conversation.assigneeId) {
        const auto = members.find((member) => member.id === conversation.assigneeId)
        const activity = await insertActivity(tx, conversation, `Assigned to ${auto?.name ?? "a teammate"} automatically`, { kind: "system", name: "RelayDesk" })
        events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
        newAssignee = auto ?? null
      }
    }

    if (newAssignee) {
      await notify(tx, {
        workspaceId: input.workspaceId,
        members,
        recipientIds: [newAssignee.id],
        type: "assigned",
        conversation: { id: conversation.id, number: conversation.number, inboxId: conversation.inboxId },
        actor: actorUser(actor),
        title: `${actorUser(actor) ? name : "RelayDesk"} assigned #${conversation.number} to you`,
        body: conversation.lastMessagePreview,
      })
    }

    events.push(await listItemEvent(tx, conversation, inbox.channel))
    await publish(tx, input.workspaceId, events)

    effects.webhooks.push({
      workspaceId: input.workspaceId,
      event: changes.status === "resolved" ? "conversation_resolved" : "conversation_updated",
      payload: { conversationId: conversation.id, conversationNumber: conversation.number, changes: Object.keys(changes).filter((key) => WEBHOOK_CHANGE_KEYS.has(key)) },
    })
    if (changes.status !== "resolved") {
      effects.automations.push({
        workspaceId: input.workspaceId,
        event: "conversation_updated",
        conversationId: conversation.id,
        fromAutomation: fromAutomation(actor),
      })
    }
    return { conversation, changed: true }
  })
  effects.run()
  return result
}

export async function setConversationLabels(input: { workspaceId: string; conversationId: string; actor: Actor; labelIds: string[] }) {
  const effects = new Effects()
  await db.transaction(async (tx) => {
    const members = await loadMembers(input.workspaceId, tx)
    const conversation = await lockConversation(tx, input.workspaceId, input.conversationId)
    const inbox = await inboxFor(tx, conversation.inboxId)
    const wanted = input.labelIds.length
      ? await tx
          .select()
          .from(schema.labels)
          .where(and(eq(schema.labels.workspaceId, input.workspaceId), inArray(schema.labels.id, input.labelIds)))
      : []
    const current = await tx
      .select({ label: schema.labels })
      .from(schema.conversationLabels)
      .innerJoin(schema.labels, eq(schema.labels.id, schema.conversationLabels.labelId))
      .where(eq(schema.conversationLabels.conversationId, conversation.id))
    const currentIds = new Set(current.map((row) => row.label.id))
    const wantedIds = new Set(wanted.map((label) => label.id))
    const added = wanted.filter((label) => !currentIds.has(label.id))
    const removed = current.map((row) => row.label).filter((label) => !wantedIds.has(label.id))
    if (!added.length && !removed.length) return

    if (removed.length) {
      await tx
        .delete(schema.conversationLabels)
        .where(
          and(
            eq(schema.conversationLabels.conversationId, conversation.id),
            inArray(schema.conversationLabels.labelId, removed.map((label) => label.id))
          )
        )
    }
    if (added.length) {
      await tx.insert(schema.conversationLabels).values(added.map((label) => ({ conversationId: conversation.id, labelId: label.id })))
    }
    const name = actorName(input.actor)
    const events: EventInput[] = []
    const texts = [
      added.length ? `${name} added ${added.length === 1 ? "label" : "labels"} ${added.map((label) => label.name).join(", ")}` : null,
      removed.length ? `${name} removed ${removed.length === 1 ? "label" : "labels"} ${removed.map((label) => label.name).join(", ")}` : null,
    ].filter(Boolean) as string[]
    for (const text of texts) {
      const activity = await insertActivity(tx, conversation, text, input.actor)
      events.push(...(await messageEvents(tx, conversation, activity, members, "message.created")))
    }
    events.push(await listItemEvent(tx, conversation, inbox.channel))
    await publish(tx, input.workspaceId, events)
    effects.webhooks.push({
      workspaceId: input.workspaceId,
      event: "conversation_updated",
      payload: { conversationId: conversation.id, conversationNumber: conversation.number, changes: ["labels"] },
    })
    effects.automations.push({
      workspaceId: input.workspaceId,
      event: "conversation_updated",
      conversationId: conversation.id,
      fromAutomation: fromAutomation(input.actor),
    })
  })
  effects.run()
}

/** An agent opened the conversation: clear its unread count for everyone. */
export async function markConversationRead(workspaceId: string, conversationId: string) {
  await db.transaction(async (tx) => {
    const [conversation] = await tx
      .update(schema.conversations)
      .set({ unreadCount: 0, agentLastSeenAt: new Date() })
      .where(
        and(
          eq(schema.conversations.id, conversationId),
          eq(schema.conversations.workspaceId, workspaceId),
          sql`${schema.conversations.unreadCount} > 0`
        )
      )
      .returning()
    if (!conversation) return
    const inbox = await inboxFor(tx, conversation.inboxId)
    await publish(tx, workspaceId, [await listItemEvent(tx, conversation, inbox.channel)])
  })
}

/** Marks a conversation unread again (shows up bold in everyone's list). */
export async function markConversationUnread(workspaceId: string, conversationId: string) {
  await db.transaction(async (tx) => {
    const [conversation] = await tx
      .update(schema.conversations)
      .set({ unreadCount: sql`greatest(${schema.conversations.unreadCount}, 1)` })
      .where(and(eq(schema.conversations.id, conversationId), eq(schema.conversations.workspaceId, workspaceId)))
      .returning()
    if (!conversation) return
    const inbox = await inboxFor(tx, conversation.inboxId)
    await publish(tx, workspaceId, [await listItemEvent(tx, conversation, inbox.channel)])
  })
}

/** Used by channel delivery to report sent/delivered/read/failed back to everyone watching. */
export async function updateMessageStatus(
  workspaceId: string,
  messageId: string,
  update: { status: MessageRow["status"]; externalId?: string | null; error?: string | null }
) {
  const order = { pending: 0, sent: 1, delivered: 2, read: 3, failed: 4 } as const
  await db.transaction(async (tx) => {
    const [message] = await tx
      .select()
      .from(schema.messages)
      .where(and(eq(schema.messages.id, messageId), eq(schema.messages.workspaceId, workspaceId)))
      .for("update")
    if (!message) return
    // Statuses only move forward (sent → delivered → read); failures can happen at any point.
    if (update.status !== "failed" && message.status !== "failed" && order[update.status] <= order[message.status] && !update.externalId) return
    const [updated] = await tx
      .update(schema.messages)
      .set({
        status: update.status,
        ...(update.externalId !== undefined ? { externalId: update.externalId } : {}),
        error: update.status === "failed" ? (update.error ?? "Couldn't deliver this message.") : null,
      })
      .where(eq(schema.messages.id, message.id))
      .returning()
    const [conversation] = await tx.select().from(schema.conversations).where(eq(schema.conversations.id, message.conversationId))
    const members = await loadMembers(workspaceId, tx)
    await publish(tx, workspaceId, await messageEvents(tx, conversation, updated, members, "message.updated"))
  })
}

export { messageEvents, listItemEvent, insertActivity, insertAutomatedReply, lockConversation, inboxFor }

/**
 * A reply someone sent from the channel's own app (e.g. Meta Business Suite), so the
 * conversation history here stays complete. Ignored if we sent it ourselves.
 */
export async function recordEcho(input: {
  inbox: InboxRow
  customerSourceId: string
  body: string
  externalId: string
  attachments?: { data: Buffer; fileName: string; contentType: string }[]
  at?: Date
}) {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.messages.id })
      .from(schema.messages)
      .where(and(eq(schema.messages.workspaceId, input.inbox.workspaceId), eq(schema.messages.externalId, input.externalId)))
      .limit(1)
    if (existing) return
    const [identity] = await tx
      .select()
      .from(schema.contactIdentities)
      .where(and(eq(schema.contactIdentities.inboxId, input.inbox.id), eq(schema.contactIdentities.sourceId, input.customerSourceId)))
      .limit(1)
    if (!identity) return
    const [conversation] = await tx
      .select()
      .from(schema.conversations)
      .where(and(eq(schema.conversations.inboxId, input.inbox.id), eq(schema.conversations.contactId, identity.contactId)))
      .orderBy(desc(schema.conversations.lastMessageAt))
      .limit(1)
      .for("update")
    if (!conversation) return
    const at = input.at ?? new Date()
    const [message] = await tx
      .insert(schema.messages)
      .values({
        workspaceId: input.inbox.workspaceId,
        conversationId: conversation.id,
        type: "outgoing",
        senderType: "system",
        body: input.body,
        attributes: { echo: true },
        externalId: input.externalId,
        status: "sent",
        createdAt: at,
      })
      .returning()
    for (const attachment of input.attachments ?? []) {
      await storeFile({ workspaceId: input.inbox.workspaceId, messageId: message.id, ...attachment }, tx).catch(() => null)
    }
    const [updated] = await tx
      .update(schema.conversations)
      .set({ lastMessageAt: at, lastMessagePreview: previewOf(input.body, input.attachments?.length ?? 0) })
      .where(eq(schema.conversations.id, conversation.id))
      .returning()
    const members = await loadMembers(input.inbox.workspaceId, tx)
    await publish(tx, input.inbox.workspaceId, [
      ...(await messageEvents(tx, updated, message, members, "message.created")),
      await listItemEvent(tx, updated, input.inbox.channel),
    ])
  })
}

/** The customer has read everything we sent up to `upTo`. */
export async function markOutgoingRead(inbox: InboxRow, customerSourceId: string, upTo: Date) {
  const [identity] = await db
    .select()
    .from(schema.contactIdentities)
    .where(and(eq(schema.contactIdentities.inboxId, inbox.id), eq(schema.contactIdentities.sourceId, customerSourceId)))
    .limit(1)
  if (!identity) return
  const rows = await db
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .innerJoin(schema.conversations, eq(schema.conversations.id, schema.messages.conversationId))
    .where(
      and(
        eq(schema.conversations.inboxId, inbox.id),
        eq(schema.conversations.contactId, identity.contactId),
        eq(schema.messages.type, "outgoing"),
        inArray(schema.messages.status, ["sent", "delivered"]),
        sql`${schema.messages.createdAt} <= ${upTo}`
      )
    )
    .limit(100)
  for (const row of rows) await updateMessageStatus(inbox.workspaceId, row.id, { status: "read" })
}
