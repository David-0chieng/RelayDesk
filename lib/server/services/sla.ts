import "server-only"

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm"

import { addBusinessMinutes } from "@/lib/shared/business-hours"

import { db, schema, type Tx } from "../db"
import type { WorkspaceInfo } from "./context"

type ConversationRow = typeof schema.conversations.$inferSelect

/** SLA deadlines for a new (or newly policied) conversation. */
export async function slaFieldsFor(
  tx: Tx,
  workspace: WorkspaceInfo,
  policyId: string | null,
  createdAt: Date
): Promise<Partial<ConversationRow>> {
  if (!policyId) return { slaPolicyId: null, firstResponseDueAt: null, resolutionDueAt: null, nextResponseDueAt: null }
  const [policy] = await tx
    .select()
    .from(schema.slaPolicies)
    .where(and(eq(schema.slaPolicies.id, policyId), eq(schema.slaPolicies.workspaceId, workspace.id)))
    .limit(1)
  if (!policy) return { slaPolicyId: null }
  const schedule = policy.businessHoursOnly ? workspace.settings.businessHours : { enabled: false, days: [] }
  const due = (minutes: number | null) => (minutes ? addBusinessMinutes(createdAt, minutes, schedule, workspace.timezone) : null)
  return {
    slaPolicyId: policy.id,
    firstResponseDueAt: due(policy.firstResponseMinutes),
    resolutionDueAt: due(policy.resolutionMinutes),
    nextResponseDueAt: null,
  }
}

/** When the customer writes again after we answered, the "next response" clock starts. */
export async function nextResponseDue(tx: Tx, workspace: WorkspaceInfo, conversation: ConversationRow, from: Date) {
  if (!conversation.slaPolicyId || !conversation.firstReplyAt) return null
  const [policy] = await tx.select().from(schema.slaPolicies).where(eq(schema.slaPolicies.id, conversation.slaPolicyId)).limit(1)
  if (!policy?.nextResponseMinutes) return null
  const schedule = policy.businessHoursOnly ? workspace.settings.businessHours : { enabled: false, days: [] }
  return addBusinessMinutes(from, policy.nextResponseMinutes, schedule, workspace.timezone)
}

/** Conversations whose SLA deadline passed without being met and that haven't been flagged yet. */
export async function overdueConversations(workspaceId: string, now = new Date()) {
  const c = schema.conversations
  return db
    .select()
    .from(c)
    .where(
      and(
        eq(c.workspaceId, workspaceId),
        ne(c.status, "resolved"),
        isNull(c.slaBreachNotifiedAt),
        sql`(
          (${c.firstReplyAt} is null and ${c.firstResponseDueAt} < ${now})
          or (${c.waitingSince} is not null and ${c.nextResponseDueAt} < ${now})
          or (${c.resolutionDueAt} < ${now})
        )`
      )
    )
    .limit(200)
}

export async function policiesById(workspaceId: string, ids: string[]) {
  if (!ids.length) return new Map<string, typeof schema.slaPolicies.$inferSelect>()
  const rows = await db
    .select()
    .from(schema.slaPolicies)
    .where(and(eq(schema.slaPolicies.workspaceId, workspaceId), inArray(schema.slaPolicies.id, ids)))
  return new Map(rows.map((row) => [row.id, row]))
}
