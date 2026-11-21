import "server-only"

import { and, eq, gt } from "drizzle-orm"
import { cookies, headers } from "next/headers"
import { cache } from "react"

import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_WORKSPACE_SETTINGS,
  type Availability,
  type NotificationPrefs,
  type Role,
  type WorkspaceSettings,
} from "@/lib/shared/types"

import { randomToken, sha256 } from "../crypto"
import { db, schema } from "../db"
import { demoEnabled } from "../demo/accounts"
import { appUrl } from "../env"
import { clientIp } from "../rate-limit"

const SESSION_DAYS = 30
const RENEW_AFTER_MS = 12 * 60 * 60 * 1000

const secureCookies = () => appUrl().startsWith("https://")
/** `__Host-` pins the cookie to this exact host over HTTPS; plain HTTP (local dev) can't use it. */
export const sessionCookieName = () => (secureCookies() ? "__Host-rd_session" : "rd_session")

export interface SessionContext {
  sessionId: string
  lastUsedAt: Date
  user: { id: string; name: string; email: string; jobTitle: string; phone: string; avatarFileId: string | null }
  workspace: { id: string; name: string; slug: string; timezone: string; settings: WorkspaceSettings; demo: boolean }
  role: Role
  availability: Availability
  notificationPrefs: NotificationPrefs
}

export function workspaceSettings(stored: Partial<WorkspaceSettings> | null | undefined): WorkspaceSettings {
  const value = stored ?? {}
  return {
    ...DEFAULT_WORKSPACE_SETTINGS,
    ...value,
    businessHours: { ...DEFAULT_WORKSPACE_SETTINGS.businessHours, ...value.businessHours },
    awayMessage: { ...DEFAULT_WORKSPACE_SETTINGS.awayMessage, ...value.awayMessage },
    greeting: { ...DEFAULT_WORKSPACE_SETTINGS.greeting, ...value.greeting },
    csat: { ...DEFAULT_WORKSPACE_SETTINGS.csat, ...value.csat },
    autoAssign: { ...DEFAULT_WORKSPACE_SETTINGS.autoAssign, ...value.autoAssign },
    autoResolve: { ...DEFAULT_WORKSPACE_SETTINGS.autoResolve, ...value.autoResolve },
    helpCenter: { ...DEFAULT_WORKSPACE_SETTINGS.helpCenter, ...value.helpCenter },
  }
}

export async function createSession(userId: string, workspaceId: string) {
  const token = randomToken(32)
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  const requestHeaders = await headers()
  await db.insert(schema.sessions).values({
    id: sha256(token),
    userId,
    workspaceId,
    userAgent: (requestHeaders.get("user-agent") ?? "").slice(0, 300),
    ip: clientIp(requestHeaders),
    expiresAt,
  })
  await writeSessionCookie(token, expiresAt)
}

async function writeSessionCookie(token: string, expires: Date) {
  ;(await cookies()).set(sessionCookieName(), token, {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: "lax",
    path: "/",
    expires,
  })
}

export async function destroySession() {
  const store = await cookies()
  const token = store.get(sessionCookieName())?.value
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)))
  store.delete(sessionCookieName())
}

/** Signs a user out everywhere, e.g. after a password reset. */
export async function destroyAllSessions(userId: string) {
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId))
}

async function loadSession(sessionId: string): Promise<SessionContext | null> {
  const { sessions, users, memberships, workspaces } = schema
  const [row] = await db
    .select({
      sessionId: sessions.id,
      sessionWorkspaceId: sessions.workspaceId,
      lastUsedAt: sessions.lastUsedAt,
      user: {
        id: users.id,
        name: users.name,
        email: users.email,
        jobTitle: users.jobTitle,
        phone: users.phone,
        avatarFileId: users.avatarFileId,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
    .limit(1)
  if (!row) return null

  // Prefer the session's workspace; fall back to any other workspace this person belongs to
  // (e.g. after being removed from the one they were using).
  const workspaceRows = await db
    .select({
      workspace: workspaces,
      role: memberships.role,
      availability: memberships.availability,
      notificationPrefs: memberships.notificationPrefs,
    })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(memberships.userId, row.user.id))
  const membership =
    workspaceRows.find((candidate) => candidate.workspace.id === row.sessionWorkspaceId) ?? workspaceRows[0]
  if (!membership) return null
  // Turning the demo off (DEMO_ACCOUNTS=off) also ends the sessions already in it.
  if (membership.workspace.demo && !demoEnabled()) return null
  if (membership.workspace.id !== row.sessionWorkspaceId) {
    await db.update(sessions).set({ workspaceId: membership.workspace.id }).where(eq(sessions.id, sessionId))
  }

  return {
    sessionId: row.sessionId,
    lastUsedAt: row.lastUsedAt,
    user: row.user,
    workspace: {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      timezone: membership.workspace.timezone,
      settings: workspaceSettings(membership.workspace.settings),
      demo: membership.workspace.demo,
    },
    role: membership.role,
    availability: membership.availability,
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS, ...membership.notificationPrefs },
  }
}

/** The signed-in agent for this request, or null. Memoized per request. */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const token = (await cookies()).get(sessionCookieName())?.value
  if (!token) return null
  return loadSession(sha256(token))
})

/**
 * Extends a session that's still in use. Only callable where cookies can be written
 * (Route Handlers and Server Actions), and only does work twice a day per session.
 */
export async function touchSession(session: SessionContext) {
  if (Date.now() - session.lastUsedAt.getTime() < RENEW_AFTER_MS) return
  const token = (await cookies()).get(sessionCookieName())?.value
  if (!token) return
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await db
    .update(schema.sessions)
    .set({ lastUsedAt: new Date(), expiresAt })
    .where(eq(schema.sessions.id, session.sessionId))
  await writeSessionCookie(token, expiresAt)
}

export async function switchWorkspace(session: SessionContext, workspaceId: string) {
  await db.update(schema.sessions).set({ workspaceId }).where(eq(schema.sessions.id, session.sessionId))
}
