import "server-only"

import { and, desc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm"

import { API_RESOURCES, type ApiKeyPermissions } from "@/lib/shared/types"

import { badRequest, notFound } from "../api"
import { generateApiKey } from "../api-keys"
import { encryptJson, randomToken, sha256 } from "../crypto"
import { db, schema } from "../db"
import { attemptDelivery } from "./webhooks"

type KeyRow = typeof schema.apiKeys.$inferSelect

export interface ApiKeyDTO {
  id: string
  name: string
  /** "rdk_" and the next 8 characters. */
  prefix: string
  /** Last 4 characters (keys made before they were kept have none). */
  lastFour: string | null
  permissions: ApiKeyPermissions
  createdBy: string | null
  createdAt: string
  lastUsedAt: string | null
  lastUsedIp: string | null
  expiresAt: string | null
  /** Set when the key was rolled: the key that replaced it. */
  replacedBy: { id: string; name: string } | null
}

/** Log entries and idempotency results are kept this long. */
const LOG_DAYS = 14
const IDEMPOTENCY_HOURS = 24

function keyDTO(key: KeyRow, creator: string | null, replacement: { id: string; name: string } | null): ApiKeyDTO {
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    lastFour: key.lastFour,
    permissions: key.permissions,
    createdBy: creator,
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
    lastUsedIp: key.lastUsedIp,
    expiresAt: key.expiresAt?.toISOString() ?? null,
    replacedBy: replacement,
  }
}

function cleanPermissions(permissions: ApiKeyPermissions): ApiKeyPermissions {
  const clean = Object.fromEntries(API_RESOURCES.map((resource) => [resource, permissions[resource] ?? "none"])) as ApiKeyPermissions
  if (API_RESOURCES.every((resource) => clean[resource] === "none")) {
    throw badRequest("Give the key access to at least one thing.", { permissions: "Pick read or write access for something." })
  }
  return clean
}

/** Every key that hasn't been revoked, newest first; expired and rolled keys stay listed until removed. */
export async function listApiKeys(workspaceId: string): Promise<ApiKeyDTO[]> {
  const rows = await db
    .select({ key: schema.apiKeys, creator: schema.users.name })
    .from(schema.apiKeys)
    .leftJoin(schema.users, eq(schema.users.id, schema.apiKeys.createdById))
    .where(and(eq(schema.apiKeys.workspaceId, workspaceId), isNull(schema.apiKeys.revokedAt)))
    .orderBy(desc(schema.apiKeys.createdAt))
  const names = new Map(rows.map(({ key }) => [key.id, key.name]))
  return rows.map(({ key, creator }) => keyDTO(key, creator, key.replacedById ? { id: key.replacedById, name: names.get(key.replacedById) ?? key.name } : null))
}

/** One key as the list shows it, with who made it and what replaced it. */
async function keyById(workspaceId: string, id: string): Promise<ApiKeyDTO> {
  const key = (await listApiKeys(workspaceId)).find((item) => item.id === id)
  if (!key) throw notFound("That API key")
  return key
}

async function insertKey(workspaceId: string, userId: string, values: { name: string; permissions: ApiKeyPermissions; expiresAt: Date | null }) {
  const token = generateApiKey()
  const [key] = await db
    .insert(schema.apiKeys)
    .values({
      workspaceId,
      name: values.name,
      prefix: token.slice(0, 12),
      lastFour: token.slice(-4),
      tokenHash: sha256(token),
      permissions: values.permissions,
      expiresAt: values.expiresAt,
      createdById: userId,
    })
    .returning()
  return { token, key }
}

/** The secret is returned once; only its SHA-256 hash is stored. */
export async function createApiKey(workspaceId: string, userId: string, input: { name: string; permissions: ApiKeyPermissions; expiresInDays: number | null }) {
  const name = input.name.trim().slice(0, 60)
  if (!name) throw badRequest("Name the key after what uses it.", { name: "Required." })
  const expiresAt = input.expiresInDays ? new Date(Date.now() + input.expiresInDays * 86_400_000) : null
  const { token, key } = await insertKey(workspaceId, userId, { name, permissions: cleanPermissions(input.permissions), expiresAt })
  return { token, key: await keyById(workspaceId, key.id) }
}

async function activeKey(workspaceId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("That API key")
  const [key] = await db
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.id, id), eq(schema.apiKeys.workspaceId, workspaceId), isNull(schema.apiKeys.revokedAt)))
  if (!key) throw notFound("That API key")
  return key
}

/** Rename a key or change what it can do; takes effect on its next request. */
export async function updateApiKey(workspaceId: string, id: string, input: { name?: string; permissions?: ApiKeyPermissions }) {
  const key = await activeKey(workspaceId, id)
  const changes: Partial<KeyRow> = {}
  if (input.name !== undefined) {
    const name = input.name.trim().slice(0, 60)
    if (!name) throw badRequest("Name the key after what uses it.", { name: "Required." })
    changes.name = name
  }
  if (input.permissions) changes.permissions = cleanPermissions(input.permissions)
  if (!Object.keys(changes).length) throw badRequest("Nothing to change.")
  await db.update(schema.apiKeys).set(changes).where(eq(schema.apiKeys.id, key.id))
  return keyById(workspaceId, key.id)
}

/**
 * Replaces a key with a new secret that has the same name, permissions and lifetime. The old key
 * keeps working for `keepOldForHours` (0 ends it straight away) so you can deploy the new one.
 */
export async function rollApiKey(workspaceId: string, userId: string, id: string, keepOldForHours: number) {
  const old = await activeKey(workspaceId, id)
  if (old.replacedById) throw badRequest("This key was already rolled. Roll the key that replaced it instead.")
  if (old.expiresAt && old.expiresAt.getTime() <= Date.now()) throw badRequest("This key has expired. Make a new key instead.")
  const lifetime = old.expiresAt ? old.expiresAt.getTime() - old.createdAt.getTime() : null
  const { token, id: newId } = await db.transaction(async (tx) => {
    const token = generateApiKey()
    const [key] = await tx
      .insert(schema.apiKeys)
      .values({
        workspaceId,
        name: old.name,
        prefix: token.slice(0, 12),
        lastFour: token.slice(-4),
        tokenHash: sha256(token),
        permissions: old.permissions,
        expiresAt: lifetime ? new Date(Date.now() + lifetime) : null,
        createdById: userId,
      })
      .returning()
    const graceEnds = new Date(Date.now() + keepOldForHours * 3_600_000)
    await tx
      .update(schema.apiKeys)
      .set(
        keepOldForHours > 0
          ? { replacedById: key.id, expiresAt: old.expiresAt && old.expiresAt < graceEnds ? old.expiresAt : graceEnds }
          : { replacedById: key.id, revokedAt: new Date() }
      )
      .where(eq(schema.apiKeys.id, old.id))
    return { token, id: key.id }
  })
  return { token, key: await keyById(workspaceId, newId) }
}

export async function revokeApiKey(workspaceId: string, id: string) {
  await db
    .update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.apiKeys.id, id), eq(schema.apiKeys.workspaceId, workspaceId)))
}

export interface ApiRequestLogDTO {
  id: string
  requestId: string
  method: string
  path: string
  status: number
  durationMs: number
  ip: string | null
  errorCode: string | null
  key: { id: string; name: string } | null
  createdAt: string
}

/** The most recent public API requests (kept for two weeks). */
export async function listApiRequests(workspaceId: string, options: { errorsOnly?: boolean; keyId?: string | null; limit?: number } = {}): Promise<ApiRequestLogDTO[]> {
  const conditions = [eq(schema.apiRequestLogs.workspaceId, workspaceId)]
  if (options.errorsOnly) conditions.push(gte(schema.apiRequestLogs.status, 400))
  if (options.keyId) conditions.push(eq(schema.apiRequestLogs.apiKeyId, options.keyId))
  const rows = await db
    .select({ log: schema.apiRequestLogs, keyName: schema.apiKeys.name })
    .from(schema.apiRequestLogs)
    .leftJoin(schema.apiKeys, eq(schema.apiKeys.id, schema.apiRequestLogs.apiKeyId))
    .where(and(...conditions))
    .orderBy(desc(schema.apiRequestLogs.createdAt), desc(schema.apiRequestLogs.id))
    .limit(Math.min(Math.max(options.limit ?? 50, 1), 200))
  return rows.map(({ log, keyName }) => ({
    id: log.id,
    requestId: log.requestId,
    method: log.method,
    path: log.path,
    status: log.status,
    durationMs: log.durationMs,
    ip: log.ip,
    errorCode: log.errorCode,
    key: log.apiKeyId ? { id: log.apiKeyId, name: keyName ?? "Deleted key" } : null,
    createdAt: log.createdAt.toISOString(),
  }))
}

/**
 * A new signing secret for a webhook. With `keepOldForHours` above 0, deliveries are signed with
 * both secrets until then, so receivers can switch over without dropping events.
 */
export async function rollWebhookSecret(workspaceId: string, id: string, keepOldForHours: number) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("That webhook")
  const [hook] = await db
    .select()
    .from(schema.webhooks)
    .where(and(eq(schema.webhooks.id, id), eq(schema.webhooks.workspaceId, workspaceId)))
  if (!hook) throw notFound("That webhook")
  const secret = `whsec_${randomToken(24)}`
  await db
    .update(schema.webhooks)
    .set({
      secret: encryptJson(secret),
      previousSecret: keepOldForHours > 0 ? hook.secret : null,
      previousSecretExpiresAt: keepOldForHours > 0 ? new Date(Date.now() + keepOldForHours * 3_600_000) : null,
    })
    .where(eq(schema.webhooks.id, hook.id))
  return { secret }
}

/** Drops request logs and idempotency results past their retention; called from the tick. */
export async function pruneApiData(workspaceId: string) {
  await db
    .delete(schema.apiRequestLogs)
    .where(and(eq(schema.apiRequestLogs.workspaceId, workspaceId), lt(schema.apiRequestLogs.createdAt, sql`now() - make_interval(days => ${LOG_DAYS})`)))
  await db
    .delete(schema.idempotencyKeys)
    .where(and(eq(schema.idempotencyKeys.workspaceId, workspaceId), lt(schema.idempotencyKeys.createdAt, sql`now() - make_interval(hours => ${IDEMPOTENCY_HOURS})`)))
}

/* ───────── Webhook deliveries ───────── */

export interface WebhookDeliveryDTO {
  id: string
  event: string
  status: "pending" | "delivered" | "failed"
  attempts: number
  responseStatus: number | null
  error: string | null
  createdAt: string
  deliveredAt: string | null
  /** When the next retry is due, while a delivery is still being retried. */
  nextAttemptAt: string | null
}

type DeliveryRow = typeof schema.webhookDeliveries.$inferSelect

function deliveryDTO(row: DeliveryRow): WebhookDeliveryDTO {
  return {
    id: row.id,
    event: row.event,
    status: row.status,
    attempts: row.attempts,
    responseStatus: row.responseStatus,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    deliveredAt: row.deliveredAt?.toISOString() ?? null,
    nextAttemptAt: row.status === "pending" && row.attempts > 0 ? row.nextAttemptAt.toISOString() : null,
  }
}

const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

/** The latest deliveries to one webhook (they're kept for 30 days), newest first. */
export async function listWebhookDeliveries(workspaceId: string, webhookId: string, options: { failedOnly?: boolean } = {}): Promise<WebhookDeliveryDTO[]> {
  if (!isUuid(webhookId)) throw notFound("That webhook")
  const conditions = [eq(schema.webhookDeliveries.workspaceId, workspaceId), eq(schema.webhookDeliveries.webhookId, webhookId)]
  if (options.failedOnly) conditions.push(ne(schema.webhookDeliveries.status, "delivered"))
  const rows = await db
    .select()
    .from(schema.webhookDeliveries)
    .where(and(...conditions))
    .orderBy(desc(schema.webhookDeliveries.createdAt))
    .limit(30)
  return rows.map(deliveryDTO)
}

/**
 * Sends a delivery again now, with the same ID and payload (so your endpoint can still spot
 * duplicates) and a fresh timestamp and signature.
 */
export async function resendWebhookDelivery(workspaceId: string, webhookId: string, deliveryId: string): Promise<WebhookDeliveryDTO> {
  if (!isUuid(webhookId) || !isUuid(deliveryId)) throw notFound("That delivery")
  const match = and(eq(schema.webhookDeliveries.id, deliveryId), eq(schema.webhookDeliveries.webhookId, webhookId), eq(schema.webhookDeliveries.workspaceId, workspaceId))
  const [delivery] = await db.select({ id: schema.webhookDeliveries.id }).from(schema.webhookDeliveries).where(match)
  if (!delivery) throw notFound("That delivery")
  await attemptDelivery(delivery.id, { force: true })
  const [row] = await db.select().from(schema.webhookDeliveries).where(match)
  return deliveryDTO(row)
}
