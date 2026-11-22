import "server-only"

import { and, eq } from "drizzle-orm"

import type { ApiAccess, ApiKeyPermissions, ApiResource } from "@/lib/shared/types"

import { HttpError } from "./api"
import { newRequestId, plausibleApiKey } from "./api-keys"
import { workspaceSettings, type SessionContext } from "./auth/session"
import { sha256 } from "./crypto"
import { db, schema } from "./db"
import { demoEnabled } from "./demo/accounts"
import { appUrl } from "./env"
import { clientIp, rateLimit } from "./rate-limit"
import { loadMembers, type MemberRow } from "./services/context"
import type { Actor } from "./services/conversations"
import { defer } from "./services/defer"
import { nudgeTick } from "./services/tick"

export const REQUESTS_PER_MINUTE = 300
export const IDEMPOTENCY_HOURS = 24
/** A first request still unfinished after this long is assumed lost, so its key can be retried. */
const IDEMPOTENCY_ABANDONED_MS = 5 * 60_000
const NO_USER = "00000000-0000-0000-0000-000000000000"

type KeyRow = typeof schema.apiKeys.$inferSelect
type WorkspaceRow = typeof schema.workspaces.$inferSelect

export interface ApiContext {
  /** API keys see the whole workspace, like an admin, limited by the key's permissions. */
  viewer: Pick<SessionContext, "user" | "workspace" | "role">
  visible: string[]
  members: MemberRow[]
  key: { id: string; name: string; permissions: ApiKeyPermissions; expiresAt: Date | null }
  requestId: string
  /**
   * Who an action is done as: the teammate in `authorId` (who must be able to open the inbox, as
   * in the dashboard), or else the key itself, shown as "sent via API".
   */
  actorFor(authorId: string | null | undefined, inboxId: string): Promise<Actor>
}

const apiError = (status: number, code: string, message: string, fields?: Record<string, string>) => new HttpError(status, message, fields, code)

const DEFAULT_CODES: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "payload_too_large",
  415: "unsupported_media_type",
  422: "unprocessable_entity",
  429: "rate_limited",
}

/* ───────────── Keys ───────────── */

async function findKey(request: Request) {
  const header = request.headers.get("authorization")
  if (!header) throw apiError(401, "authentication_required", "Send your API key in the Authorization header: Authorization: Bearer rdk_…")
  const token = /^Bearer\s+(\S+)\s*$/i.exec(header)?.[1]
  if (!token) throw apiError(401, "invalid_authorization_header", "The Authorization header should look like this: Bearer rdk_…")
  if (!plausibleApiKey(token)) throw apiError(401, "invalid_api_key", "This isn't a valid RelayDesk API key. Check that you copied all of it.")
  const [row] = await db
    .select({ key: schema.apiKeys, workspace: schema.workspaces })
    .from(schema.apiKeys)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.apiKeys.workspaceId))
    .where(eq(schema.apiKeys.tokenHash, sha256(token)))
    .limit(1)
  if (!row) throw apiError(401, "invalid_api_key", "This API key doesn't exist. Check that you copied all of it.")
  // Keys made in the demo stop working once the demo is turned off (DEMO_ACCOUNTS=off).
  if (row.workspace.demo && !demoEnabled()) throw apiError(401, "invalid_api_key", "This API key doesn't exist. Check that you copied all of it.")
  return row
}

function assertUsable(key: KeyRow) {
  if (key.revokedAt) throw apiError(401, "api_key_revoked", "This API key was revoked. An admin can make a new one in Settings → API & webhooks.")
  if (key.expiresAt && key.expiresAt.getTime() <= Date.now()) {
    throw apiError(
      401,
      "api_key_expired",
      key.replacedById
        ? `This API key was rolled, and stopped working at ${key.expiresAt.toISOString()}. Use the key that replaced it.`
        : `This API key expired at ${key.expiresAt.toISOString()}. An admin can make a new one in Settings → API & webhooks.`
    )
  }
}

const READ_METHODS = new Set(["GET", "HEAD"])

export function accessNeeded(method: string): Exclude<ApiAccess, "none"> {
  return READ_METHODS.has(method) ? "read" : "write"
}

function assertPermission(permissions: ApiKeyPermissions, resource: ApiResource, method: string) {
  const needed = accessNeeded(method)
  const granted = permissions[resource] ?? "none"
  if (granted === "write" || granted === needed) return
  throw apiError(
    403,
    "insufficient_permissions",
    `This API key can't ${needed === "read" ? "read" : "change"} ${resource}. An admin can give it ${needed === "read" ? "Read" : "Write"} access to ${resource} in Settings → API & webhooks.`
  )
}

async function touchKey(key: KeyRow, ip: string) {
  if (key.lastUsedAt && Date.now() - key.lastUsedAt.getTime() < 60_000 && key.lastUsedIp === ip) return
  await db.update(schema.apiKeys).set({ lastUsedAt: new Date(), lastUsedIp: ip }).where(eq(schema.apiKeys.id, key.id))
}

async function buildContext(key: KeyRow, workspace: WorkspaceRow, requestId: string): Promise<ApiContext> {
  const [members, inboxes] = await Promise.all([
    loadMembers(workspace.id),
    db.select({ id: schema.inboxes.id }).from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspace.id)),
  ])
  return {
    viewer: {
      user: { id: NO_USER, name: key.name, email: "", jobTitle: "", phone: "", avatarFileId: null },
      workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug, timezone: workspace.timezone, settings: workspaceSettings(workspace.settings), demo: workspace.demo },
      role: "admin",
    },
    visible: inboxes.map((inbox) => inbox.id),
    members,
    key: { id: key.id, name: key.name, permissions: key.permissions, expiresAt: key.expiresAt },
    requestId,
    async actorFor(authorId, inboxId) {
      if (!authorId) return { kind: "system", name: key.name, viaApi: true }
      const member = members.find((candidate) => candidate.id === authorId)
      if (!member) throw apiError(400, "unknown_author", "authorId isn't a member of this workspace.", { authorId: "Unknown teammate." })
      if (member.role !== "admin") {
        const [access] = await db
          .select({ userId: schema.inboxMembers.userId })
          .from(schema.inboxMembers)
          .where(and(eq(schema.inboxMembers.inboxId, inboxId), eq(schema.inboxMembers.userId, member.id)))
          .limit(1)
        if (!access) throw apiError(400, "author_without_access", `${member.name} doesn't have access to this inbox.`, { authorId: "No access to this inbox." })
      }
      return { kind: "user", member }
    },
  }
}

/* ───────────── Idempotency ───────────── */

/**
 * Stripe-style idempotent POSTs: the first response for a key (2xx or 4xx) is saved for 24 hours
 * and replayed for retries of the same request. 5xx responses aren't saved, so they can be retried.
 */
async function idempotent(request: Request, key: KeyRow, workspaceId: string, run: () => Promise<Response>): Promise<Response> {
  const idempotencyKey = (request.headers.get("idempotency-key") ?? "").trim()
  if (!/^[\x21-\x7e]{1,255}$/.test(idempotencyKey)) {
    throw apiError(400, "invalid_idempotency_key", "Idempotency-Key must be 1 to 255 printable ASCII characters. A UUID works well.")
  }
  const url = new URL(request.url)
  const requestHash = sha256(`${request.method} ${url.pathname}${url.search}\n${await request.clone().text()}`)
  const table = schema.idempotencyKeys

  for (let attempt = 0; attempt < 3; attempt++) {
    const [reserved] = await db
      .insert(table)
      .values({ workspaceId, apiKeyId: key.id, key: idempotencyKey, requestHash })
      .onConflictDoNothing()
      .returning({ id: table.id })
    if (reserved) {
      const response = await run()
      if (response.status >= 500) {
        await db.delete(table).where(eq(table.id, reserved.id))
      } else {
        await db
          .update(table)
          .set({ responseStatus: response.status, responseBody: await response.clone().text(), completedAt: new Date() })
          .where(eq(table.id, reserved.id))
      }
      return response
    }
    const [existing] = await db
      .select()
      .from(table)
      .where(and(eq(table.apiKeyId, key.id), eq(table.key, idempotencyKey)))
      .limit(1)
    if (!existing) continue
    const age = Date.now() - existing.createdAt.getTime()
    if (age > IDEMPOTENCY_HOURS * 3_600_000 || (!existing.completedAt && age > IDEMPOTENCY_ABANDONED_MS)) {
      await db.delete(table).where(eq(table.id, existing.id))
      continue
    }
    if (existing.requestHash !== requestHash) {
      throw apiError(422, "idempotency_key_reused", "This Idempotency-Key was already used for a different request. Use a new key for each new request.")
    }
    if (!existing.completedAt) throw apiError(409, "idempotency_key_in_use", "A request with this Idempotency-Key is still in progress. Retry in a moment.")
    return new Response(existing.responseBody, {
      status: existing.responseStatus ?? 200,
      headers: { "Content-Type": "application/json", "Idempotent-Replayed": "true" },
    })
  }
  throw apiError(409, "idempotency_key_in_use", "A request with this Idempotency-Key is still in progress. Retry in a moment.")
}

/* ───────────── Responses ───────────── */

/** Stored files come back as absolute links, since API clients aren't on our origin. */
function absoluteFileUrls(value: unknown, base: string): unknown {
  if (typeof value === "string") return value.startsWith("/api/files/") ? `${base}${value}` : value
  if (Array.isArray(value)) return value.map((item) => absoluteFileUrls(item, base))
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, absoluteFileUrls(item, base)]))
  }
  return value
}

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(absoluteFileUrls(data, appUrl()), init)
}

/** Addresses under /api/v1 that aren't an endpoint (app/api/v1/[...path]): the usual JSON error, not a web page. */
export const unknownEndpoint = apiRoute<unknown>(async (request) => {
  throw apiError(404, "not_found", `There's no ${request.method} ${new URL(request.url).pathname} endpoint. Every endpoint is listed at ${appUrl()}/docs/api.`)
})

/** The methods an endpoint doesn't have: 405, saying which ones it does, in the same JSON as every other error. */
export function methodNotAllowed(allowed: string[]) {
  const handler = apiRoute<unknown>(async (request) => {
    throw apiError(405, "method_not_allowed", `${new URL(request.url).pathname} doesn't take ${request.method}. Use ${allowed.join(" or ")}.`)
  })
  return async (request: Request, context: { params: Promise<unknown> }) => {
    const response = await handler(request, context)
    response.headers.set("Allow", allowed.join(", "))
    return response
  }
}


function errorResponse(error: unknown, requestId: string) {
  if (error instanceof HttpError) {
    const code = error.code ?? (error.status === 400 && error.fields ? "validation_failed" : (DEFAULT_CODES[error.status] ?? (error.status >= 500 ? "internal_error" : "error")))
    return { code, response: Response.json({ error: error.message, code, ...(error.fields ? { fields: error.fields } : {}), requestId }, { status: error.status }) }
  }
  console.error(`[api] request ${requestId} failed:`, error)
  const code = "internal_error"
  return {
    code,
    response: Response.json(
      { error: "Something went wrong on our side. Try again; if it keeps happening, contact support with this request ID.", code, requestId },
      { status: 500 }
    ),
  }
}

/** redirect()/notFound() from next/navigation work by throwing; they must pass through. */
const isNavigationSignal = (error: unknown) => Boolean(error && typeof error === "object" && "digest" in error)

/**
 * Route Handler for the public API: API key authentication, per-resource permissions, rate
 * limiting, idempotent POSTs, request IDs, JSON errors with codes, and a log of every request.
 * `resource` is what the endpoint reads (GET) or changes (anything else); leave it out for
 * endpoints any valid key may call.
 */
export function apiRoute<P = Record<string, string>>(
  handler: (request: Request, api: ApiContext, params: P) => Promise<Response>,
  options: { resource?: ApiResource } = {}
) {
  return async (request: Request, context: { params: Promise<P> }) => {
    const started = Date.now()
    const requestId = newRequestId()
    const headers = new Headers({ "Request-Id": requestId, "Cache-Control": "no-store" })
    const ip = clientIp(request.headers)
    let found: Awaited<ReturnType<typeof findKey>> | null = null
    let errorCode: string | null = null
    // Only the first request over the limit in each window is logged, so a flood can't fill the log.
    let logThis = true
    let response: Response

    const fail = (error: unknown) => {
      const result = errorResponse(error, requestId)
      errorCode = result.code
      return result.response
    }

    try {
      found = await findKey(request)
      const { key, workspace } = found

      // Before the revoked/expired check, so a leaked key that was revoked can't be replayed at any rate.
      const limit = await rateLimit(`api:${key.id}`, REQUESTS_PER_MINUTE, 60)
      headers.set("X-RateLimit-Limit", String(REQUESTS_PER_MINUTE))
      headers.set("X-RateLimit-Remaining", String(Math.max(0, REQUESTS_PER_MINUTE - limit.count)))
      headers.set("X-RateLimit-Reset", String(Math.ceil(limit.resetAt.getTime() / 1000)))
      if (!limit.allowed) {
        logThis = limit.count === REQUESTS_PER_MINUTE + 1
        const wait = Math.max(1, Math.ceil((limit.resetAt.getTime() - Date.now()) / 1000))
        headers.set("Retry-After", String(wait))
        throw apiError(429, "rate_limited", `Too many requests: each API key can make ${REQUESTS_PER_MINUTE} a minute. Try again in ${wait} seconds.`)
      }
      assertUsable(key)
      if (options.resource) assertPermission(key.permissions, options.resource, request.method)
      await touchKey(key, ip)
      // An integration that only uses the API still gets its webhook retries and other background work on time.
      nudgeTick(workspace.id)

      const api = await buildContext(key, workspace, requestId)
      const params = await context.params
      const run = async () => {
        try {
          return await handler(request, api, params)
        } catch (error) {
          if (isNavigationSignal(error)) throw error
          return fail(error)
        }
      }
      response = request.method === "POST" && request.headers.has("idempotency-key") ? await idempotent(request, key, workspace.id, run) : await run()
      if (response.headers.get("Idempotent-Replayed") && response.status >= 400) {
        errorCode = ((await response.clone().json().catch(() => null)) as { code?: string } | null)?.code ?? null
      }
    } catch (error) {
      if (isNavigationSignal(error)) throw error
      response = fail(error)
    }

    for (const [name, value] of headers) response.headers.set(name, value)
    if (response.status === 401) {
      // RFC 6750: say which scheme to use and, when a token was sent, that it was the problem.
      const reason = errorCode === "authentication_required" ? "" : errorCode === "invalid_authorization_header" ? ', error="invalid_request"' : ', error="invalid_token"'
      response.headers.set("WWW-Authenticate", `Bearer realm="RelayDesk API"${reason}`)
    }
    if (errorCode === "insufficient_permissions" && options.resource) {
      response.headers.set("X-RelayDesk-Required-Permission", `${options.resource}:${accessNeeded(request.method)}`)
    }
    if (found && logThis) {
      const url = new URL(request.url)
      const entry = {
        workspaceId: found.workspace.id,
        apiKeyId: found.key.id,
        requestId,
        method: request.method,
        path: `${url.pathname}${url.search}`.slice(0, 500),
        status: response.status,
        durationMs: Date.now() - started,
        ip,
        errorCode,
      }
      defer(() => db.insert(schema.apiRequestLogs).values(entry))
    }
    return response
  }
}
