import "server-only"

import { and, eq, inArray } from "drizzle-orm"

import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs, type Role, type WorkspaceSettings } from "@/lib/shared/types"

import { workspaceSettings, type SessionContext } from "../auth/session"
import { db, schema, type Tx } from "../db"

export interface WorkspaceInfo {
  id: string
  name: string
  slug: string
  timezone: string
  settings: WorkspaceSettings
  demo: boolean
}

export async function loadWorkspace(workspaceId: string, tx: Tx = db): Promise<WorkspaceInfo> {
  const [row] = await tx.select().from(schema.workspaces).where(eq(schema.workspaces.id, workspaceId)).limit(1)
  if (!row) throw new Error(`Workspace ${workspaceId} not found`)
  return { id: row.id, name: row.name, slug: row.slug, timezone: row.timezone, settings: workspaceSettings(row.settings), demo: row.demo }
}

export interface MemberRow {
  id: string
  name: string
  email: string
  jobTitle: string
  phone: string
  avatarFileId: string | null
  role: Role
  availability: "online" | "busy" | "offline"
  lastSeenAt: Date | null
  notificationPrefs: NotificationPrefs
}

/** People in a workspace, with their role and presence. */
export async function loadMembers(workspaceId: string, tx: Tx = db): Promise<MemberRow[]> {
  const rows = await tx
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      jobTitle: schema.users.jobTitle,
      phone: schema.users.phone,
      avatarFileId: schema.users.avatarFileId,
      role: schema.memberships.role,
      availability: schema.memberships.availability,
      lastSeenAt: schema.memberships.lastSeenAt,
      notificationPrefs: schema.memberships.notificationPrefs,
    })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.workspaceId, workspaceId))
    .orderBy(schema.users.name)
  return rows.map((row) => ({ ...row, notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS, ...row.notificationPrefs } }))
}

/** Online = set to "online" and seen by the live stream in the last 90 seconds. */
export const PRESENCE_WINDOW_MS = 90_000
export const isOnline = (member: Pick<MemberRow, "availability" | "lastSeenAt">, now = Date.now()) =>
  member.availability === "online" && Boolean(member.lastSeenAt && now - member.lastSeenAt.getTime() < PRESENCE_WINDOW_MS)

/** Inboxes this person may see: admins see all; agents see the ones they're a member of. */
export async function visibleInboxIds(session: Pick<SessionContext, "role" | "user" | "workspace">, tx: Tx = db) {
  if (session.role === "admin") {
    const rows = await tx
      .select({ id: schema.inboxes.id })
      .from(schema.inboxes)
      .where(eq(schema.inboxes.workspaceId, session.workspace.id))
    return rows.map((row) => row.id)
  }
  const rows = await tx
    .select({ id: schema.inboxMembers.inboxId })
    .from(schema.inboxMembers)
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.inboxMembers.inboxId))
    .where(and(eq(schema.inboxMembers.userId, session.user.id), eq(schema.inboxes.workspaceId, session.workspace.id)))
  return rows.map((row) => row.id)
}

export async function inboxMemberIds(inboxIds: string[], tx: Tx = db) {
  if (!inboxIds.length) return new Map<string, string[]>()
  const rows = await tx.select().from(schema.inboxMembers).where(inArray(schema.inboxMembers.inboxId, inboxIds))
  const map = new Map<string, string[]>()
  for (const row of rows) map.set(row.inboxId, [...(map.get(row.inboxId) ?? []), row.userId])
  return map
}
