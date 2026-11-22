import "server-only"

import { and, eq, inArray, ne, sql } from "drizzle-orm"

import { schema, type Tx } from "../db"
import { isOnline, loadMembers, type MemberRow } from "./context"

/**
 * Round-robin auto-assignment: among the inbox's members (narrowed to the conversation's team,
 * if any) who are online and under the workspace's open-conversation cap, pick whoever got an
 * automatic assignment least recently, breaking ties by the lightest current load. A team with
 * automatic assignment off keeps its conversations unassigned for its members to take.
 */
export async function pickAssignee(
  tx: Tx,
  input: { workspaceId: string; inboxId: string; teamId: string | null; maxOpenPerAgent: number | null; members?: MemberRow[] }
): Promise<MemberRow | null> {
  const members = input.members ?? (await loadMembers(input.workspaceId, tx))
  const inboxMemberRows = await tx
    .select({ userId: schema.inboxMembers.userId })
    .from(schema.inboxMembers)
    .where(eq(schema.inboxMembers.inboxId, input.inboxId))
  let candidateIds = new Set(inboxMemberRows.map((row) => row.userId))

  if (input.teamId) {
    const [team] = await tx.select({ autoAssign: schema.teams.autoAssign }).from(schema.teams).where(eq(schema.teams.id, input.teamId)).limit(1)
    if (team && !team.autoAssign) return null
    if (team) {
      const teamRows = await tx
        .select({ userId: schema.teamMembers.userId })
        .from(schema.teamMembers)
        .where(eq(schema.teamMembers.teamId, input.teamId))
      const teamIds = new Set(teamRows.map((row) => row.userId))
      candidateIds = new Set([...candidateIds].filter((id) => teamIds.has(id)))
    }
  }

  const now = Date.now()
  const online = members.filter((member) => candidateIds.has(member.id) && isOnline(member, now))
  if (!online.length) return null

  const ids = online.map((member) => member.id)
  const load = await tx
    .select({ assigneeId: schema.conversations.assigneeId, open: sql<number>`count(*)::int` })
    .from(schema.conversations)
    .where(
      and(
        eq(schema.conversations.workspaceId, input.workspaceId),
        inArray(schema.conversations.assigneeId, ids),
        ne(schema.conversations.status, "resolved")
      )
    )
    .groupBy(schema.conversations.assigneeId)
  const openBy = new Map(load.map((row) => [row.assigneeId, row.open]))

  // Who got an automatic assignment least recently goes next (the "round" in round-robin).
  const turns = await tx
    .select({ userId: schema.memberships.userId, lastAt: schema.memberships.lastAutoAssignedAt })
    .from(schema.memberships)
    .where(and(eq(schema.memberships.workspaceId, input.workspaceId), inArray(schema.memberships.userId, ids)))
  const lastAssigned = new Map(turns.map((row) => [row.userId, row.lastAt?.getTime() ?? 0]))

  const eligible = online.filter(
    (member) => input.maxOpenPerAgent == null || (openBy.get(member.id) ?? 0) < input.maxOpenPerAgent
  )
  eligible.sort(
    (a, b) =>
      (lastAssigned.get(a.id) ?? 0) - (lastAssigned.get(b.id) ?? 0) || (openBy.get(a.id) ?? 0) - (openBy.get(b.id) ?? 0)
  )
  const chosen = eligible[0] ?? null
  if (chosen) {
    await tx
      .update(schema.memberships)
      .set({ lastAutoAssignedAt: new Date() })
      .where(and(eq(schema.memberships.workspaceId, input.workspaceId), eq(schema.memberships.userId, chosen.id)))
  }
  return chosen
}
