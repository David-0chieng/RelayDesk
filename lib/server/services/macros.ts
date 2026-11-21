import "server-only"

import { and, asc, eq, or, sql } from "drizzle-orm"

import { ACTIONS, type Action } from "@/lib/shared/automation"
import type { MacroDTO } from "@/lib/shared/dto"
import { fillVariables, variablesFor } from "@/lib/shared/variables"

import { badRequest, forbidden, HttpError, notFound } from "../api"
import type { AgentContext } from "../app-context"
import { db, schema } from "../db"
import { publishNow } from "../realtime/publish"
import { cleanActions } from "./admin"
import { performAction } from "./automation"
import { recordActivity, type Actor } from "./conversations"
import { findVisibleConversation } from "./queries"

type MacroRow = typeof schema.macros.$inferSelect

/** In "Assign to", this stands for whoever runs the macro. */
export const MACRO_ME = "me"
const MAX_CONVERSATIONS_PER_RUN = 25

const macroDTO = (row: MacroRow): MacroDTO => ({
  id: row.id,
  name: row.name,
  visibility: row.visibility,
  actions: row.actions as MacroDTO["actions"],
  ownerId: row.ownerId,
  runCount: row.runCount,
  lastRunAt: row.lastRunAt?.toISOString() ?? null,
})

const visibleTo = (workspaceId: string, userId: string) =>
  and(eq(schema.macros.workspaceId, workspaceId), or(eq(schema.macros.visibility, "shared"), eq(schema.macros.ownerId, userId)))

/** The team's shared macros and the person's own, by name. */
export async function listMacros(workspaceId: string, userId: string): Promise<MacroDTO[]> {
  const rows = await db.select().from(schema.macros).where(visibleTo(workspaceId, userId)).orderBy(asc(sql`lower(${schema.macros.name})`))
  return rows.map(macroDTO)
}

/** Shared macros are the admins' to change; personal ones only their owner's. */
const canEdit = (row: MacroRow, context: AgentContext) => (row.visibility === "shared" ? context.session.role === "admin" : row.ownerId === context.me.id)

async function changed(workspaceId: string, row: { visibility: string; ownerId: string | null }) {
  const audience = row.visibility === "shared" || !row.ownerId ? ("agents" as const) : (`user:${row.ownerId}` as const)
  await publishNow(workspaceId, [{ audience, type: "workspace.updated", payload: { section: "macros" } }])
}

export interface MacroInput {
  name: string
  visibility: "personal" | "shared"
  actions: Action[]
}

export async function saveMacro(context: AgentContext, id: string | null, input: MacroInput) {
  const workspaceId = context.session.workspace.id
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 80)
  if (!name) throw badRequest("Give the macro a name.", { name: "Required." })
  if (input.visibility === "shared" && context.session.role !== "admin") throw forbidden("Only admins can share macros with the whole team.")
  const actions = cleanActions(input.actions)
  const memberIds = new Set(context.members.map((member) => member.id))
  for (const action of actions) {
    const [value] = action.params
    if (action.type === "assign_agent" && value !== MACRO_ME && value !== "none" && !memberIds.has(value)) {
      throw badRequest("That teammate isn't in this workspace anymore.")
    }
  }
  const values = { name, visibility: input.visibility, ownerId: input.visibility === "personal" ? context.me.id : null, actions, updatedAt: new Date() }

  if (id) {
    const [existing] = await db.select().from(schema.macros).where(and(eq(schema.macros.id, id), visibleTo(workspaceId, context.me.id)))
    if (!existing) throw notFound("That macro")
    if (!canEdit(existing, context)) throw forbidden(existing.visibility === "shared" ? "Only admins can change shared macros." : "You can only change your own macros.")
    await db.update(schema.macros).set(values).where(eq(schema.macros.id, existing.id))
    await changed(workspaceId, existing)
    if (existing.visibility !== values.visibility) await changed(workspaceId, values)
    return existing.id
  }
  const [created] = await db.insert(schema.macros).values({ workspaceId, createdById: context.me.id, ...values }).returning({ id: schema.macros.id })
  await changed(workspaceId, values)
  return created.id
}

export async function deleteMacro(context: AgentContext, id: string) {
  const workspaceId = context.session.workspace.id
  const [existing] = await db.select().from(schema.macros).where(and(eq(schema.macros.id, id), visibleTo(workspaceId, context.me.id)))
  if (!existing) throw notFound("That macro")
  if (!canEdit(existing, context)) throw forbidden(existing.visibility === "shared" ? "Only admins can delete shared macros." : "You can only delete your own macros.")
  await db.delete(schema.macros).where(eq(schema.macros.id, existing.id))
  await changed(workspaceId, existing)
}

export interface MacroRunResult {
  conversationId: string
  number: number
  /** Steps that couldn't be done, with the reason (the others still ran). */
  failed: { action: string; error: string }[]
}

const actionLabel = (action: Action) => ACTIONS.find((item) => item.type === action.type)?.label ?? action.type

/**
 * Runs a macro's actions in order on each conversation, as the person running it. A step that
 * can't be done (say, WhatsApp's 24-hour window has closed) is reported and the rest still run.
 */
export async function runMacro(context: AgentContext, macroId: string, conversationIds: string[]): Promise<MacroRunResult[]> {
  const workspaceId = context.session.workspace.id
  if (!conversationIds.length) throw badRequest("Pick at least one conversation.")
  if (conversationIds.length > MAX_CONVERSATIONS_PER_RUN) throw badRequest(`Run a macro on up to ${MAX_CONVERSATIONS_PER_RUN} conversations at a time.`)
  const [macro] = await db.select().from(schema.macros).where(and(eq(schema.macros.id, macroId), visibleTo(workspaceId, context.me.id)))
  if (!macro) throw notFound("That macro")
  const actor: Actor = { kind: "user", member: context.me }

  // Check them all first, so a conversation the person can't open doesn't leave the run half done.
  const rows = []
  for (const id of [...new Set(conversationIds)]) rows.push(await findVisibleConversation(context.session, context.visible, id))

  const results: MacroRunResult[] = []
  for (const row of rows) {
    const values = variablesFor({ contact: row.contact, agent: context.me, conversationNumber: row.conversation.number, inboxName: row.inbox.name })
    await recordActivity({ workspaceId, conversationId: row.conversation.id, actor, text: `${context.me.name} ran the macro “${macro.name}”` })
    const failed: MacroRunResult["failed"] = []
    for (const action of macro.actions as Action[]) {
      const [first] = action.params
      const prepared: Action =
        action.type === "assign_agent" && first === MACRO_ME
          ? { ...action, params: [context.me.id] }
          : action.type === "send_message" || action.type === "add_note"
            ? { ...action, params: [fillVariables(first ?? "", values)] }
            : action
      try {
        await performAction(prepared, { workspaceId, conversationId: row.conversation.id }, actor)
      } catch (error) {
        failed.push({ action: actionLabel(action), error: error instanceof HttpError || error instanceof Error ? error.message : "Something went wrong." })
      }
    }
    results.push({ conversationId: row.conversation.id, number: row.conversation.number, failed })
  }
  await db
    .update(schema.macros)
    .set({ runCount: sql`${schema.macros.runCount} + ${rows.length}`, lastRunAt: new Date() })
    .where(eq(schema.macros.id, macro.id))
  return results
}
