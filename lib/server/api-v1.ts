import "server-only"

import { and, eq, isNull } from "drizzle-orm"

import { HttpError, json, route } from "./api"
import { workspaceSettings, type SessionContext } from "./auth/session"
import { sha256 } from "./crypto"
import { db, schema } from "./db"
import { rateLimit } from "./rate-limit"
import { loadMembers, type MemberRow } from "./services/context"
import type { Actor } from "./services/conversations"

const REQUESTS_PER_MINUTE = 300
const NO_USER = "00000000-0000-0000-0000-000000000000"

export interface ApiContext {
  /** API keys see the whole workspace, like an admin. */
  viewer: Pick<SessionContext, "user" | "workspace" | "role">
  visible: string[]
  members: MemberRow[]
  key: { id: string; name: string }
  /**
   * Who an action is done as: the teammate in `authorId` (who must be able to open the inbox, as
   * in the dashboard), or else the key itself, shown as "sent via API".
   */
  actorFor(authorId: string | null | undefined, inboxId: string): Promise<Actor>
}

async function apiContext(request: Request): Promise<ApiContext> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(rdk_[A-Za-z0-9_-]{20,})\s*$/)?.[1]
  if (!token) throw new HttpError(401, "Send your API key in the Authorization header: Bearer rdk_…")
  const [row] = await db
    .select({ key: schema.apiKeys, workspace: schema.workspaces })
    .from(schema.apiKeys)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.apiKeys.workspaceId))
    .where(and(eq(schema.apiKeys.tokenHash, sha256(token)), isNull(schema.apiKeys.revokedAt)))
    .limit(1)
  if (!row) throw new HttpError(401, "This API key doesn't exist or was revoked.")

  const limit = await rateLimit(`api:${row.key.id}`, REQUESTS_PER_MINUTE, 60)
  if (!limit.allowed) {
    throw new HttpError(429, `Too many requests: the limit is ${REQUESTS_PER_MINUTE} a minute per key. Try again at ${limit.resetAt.toISOString()}.`)
  }
  if (!row.key.lastUsedAt || Date.now() - row.key.lastUsedAt.getTime() > 60_000) {
    await db.update(schema.apiKeys).set({ lastUsedAt: new Date() }).where(eq(schema.apiKeys.id, row.key.id))
  }

  const [members, inboxes] = await Promise.all([
    loadMembers(row.workspace.id),
    db.select({ id: schema.inboxes.id }).from(schema.inboxes).where(eq(schema.inboxes.workspaceId, row.workspace.id)),
  ])
  const key = { id: row.key.id, name: row.key.name }
  return {
    viewer: {
      user: { id: NO_USER, name: key.name, email: "", jobTitle: "", phone: "", avatarFileId: null },
      workspace: {
        id: row.workspace.id,
        name: row.workspace.name,
        slug: row.workspace.slug,
        timezone: row.workspace.timezone,
        settings: workspaceSettings(row.workspace.settings),
      },
      role: "admin",
    },
    visible: inboxes.map((inbox) => inbox.id),
    members,
    key,
    async actorFor(authorId, inboxId) {
      if (!authorId) return { kind: "system", name: key.name, viaApi: true }
      const member = members.find((candidate) => candidate.id === authorId)
      if (!member) throw new HttpError(400, "authorId isn't a member of this workspace.", { authorId: "Unknown teammate." })
      if (member.role !== "admin") {
        const [access] = await db
          .select({ userId: schema.inboxMembers.userId })
          .from(schema.inboxMembers)
          .where(and(eq(schema.inboxMembers.inboxId, inboxId), eq(schema.inboxMembers.userId, member.id)))
          .limit(1)
        if (!access) throw new HttpError(400, `${member.name} doesn't have access to this inbox.`, { authorId: "No access to this inbox." })
      }
      return { kind: "user", member }
    },
  }
}

/** Route Handler for the public API: Bearer key auth, rate limiting and JSON errors. */
export function apiRoute<P = Record<string, string>>(handler: (request: Request, api: ApiContext, params: P) => Promise<Response>) {
  return route<P>(async (request, { params }) => handler(request, await apiContext(request), await params))
}

export { json }
