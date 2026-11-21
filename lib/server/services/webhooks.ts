import "server-only"

import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

import { and, eq, lte, sql } from "drizzle-orm"

import { decryptJson, hmacHex } from "../crypto"
import { db, schema } from "../db"
import { isProduction } from "../env"
import { defer } from "./defer"

export const WEBHOOK_EVENTS = [
  "conversation_created",
  "conversation_updated",
  "conversation_resolved",
  "message_created",
  "contact_created",
  "contact_updated",
  "csat_submitted",
] as const

/** Waits between attempts: eight tries over about two days before a delivery is marked failed. */
export const RETRY_MINUTES = [1, 5, 30, 120, 360, 720, 1440]

function isPrivateAddress(address: string) {
  if (isIP(address) === 6) {
    const value = address.toLowerCase()
    return value === "::1" || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80") || value === "::" || value.startsWith("::ffff:127.") || value.startsWith("::ffff:10.") || value.startsWith("::ffff:192.168.")
  }
  const [a, b] = address.split(".").map(Number)
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

/** Webhook targets must be public HTTPS URLs (plain HTTP and localhost are allowed in development). */
export async function assertPublicUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error("Enter a full URL, starting with https://")
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !isProduction)) throw new Error("Use an https:// URL.")
  if (!isProduction) return url
  const addresses = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true }).catch(() => [])
  if (!addresses.length) throw new Error("That host name doesn't resolve.")
  if (addresses.some((entry) => isPrivateAddress(entry.address))) throw new Error("Webhooks can't point at private network addresses.")
  return url
}

export function webhookSignature(secret: string, timestamp: string, body: string) {
  return `sha256=${hmacHex(secret, `${timestamp}.${body}`)}`
}

/**
 * X-RelayDesk-Signature always holds exactly one signature, made with the current secret, so
 * receivers that compare the whole header keep working. While a rolled secret is still accepted,
 * its signature goes in a header of its own for receivers that haven't switched yet.
 */
export function webhookSignatureHeaders(secret: string, previousSecret: string | null, timestamp: string, body: string): Record<string, string> {
  return {
    "X-RelayDesk-Signature": webhookSignature(secret, timestamp, body),
    ...(previousSecret ? { "X-RelayDesk-Signature-Previous": webhookSignature(previousSecret, timestamp, body) } : {}),
  }
}

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

/** Queues an event for subscribed webhooks once the current request has finished. */
export function emitWebhook(workspaceId: string, event: WebhookEvent, payload: Record<string, unknown>) {
  defer(() => queueWebhooks(workspaceId, event, payload))
}

export const contactHookPayload = (contact: { id: string; name: string; email: string | null; phone: string | null; company: string; identifier?: string | null }) => ({
  contactId: contact.id,
  name: contact.name,
  email: contact.email,
  phone: contact.phone,
  company: contact.company,
  identifier: contact.identifier ?? null,
})

export async function queueWebhooks(workspaceId: string, event: string, payload: Record<string, unknown>) {
  const hooks = await db
    .select()
    .from(schema.webhooks)
    .where(and(eq(schema.webhooks.workspaceId, workspaceId), eq(schema.webhooks.enabled, true)))
  const matching = hooks.filter((hook) => hook.events.includes(event))
  if (!matching.length) return
  const deliveries = await db
    .insert(schema.webhookDeliveries)
    .values(matching.map((hook) => ({ workspaceId, webhookId: hook.id, event, payload })))
    .returning()
  for (const delivery of deliveries) await attemptDelivery(delivery.id)
}

/** Sends one "ping" event to a single webhook, so admins can check their endpoint. */
export async function sendTestDelivery(workspaceId: string, webhookId: string) {
  const [hook] = await db
    .select({ id: schema.webhooks.id })
    .from(schema.webhooks)
    .where(and(eq(schema.webhooks.id, webhookId), eq(schema.webhooks.workspaceId, workspaceId)))
  if (!hook) return null
  const [delivery] = await db
    .insert(schema.webhookDeliveries)
    .values({ workspaceId, webhookId: hook.id, event: "ping", payload: { message: "This is a test event from RelayDesk settings." } })
    .returning()
  await attemptDelivery(delivery.id)
  const [result] = await db.select().from(schema.webhookDeliveries).where(eq(schema.webhookDeliveries.id, delivery.id))
  return { delivered: result.status === "delivered", status: result.responseStatus, error: result.error }
}

/**
 * One attempt at a delivery. Failures are retried on the RETRY_MINUTES schedule; `force` sends a
 * delivery that already finished (a manual resend), which gets that one attempt only.
 */
export async function attemptDelivery(deliveryId: string, options: { force?: boolean } = {}) {
  const [row] = await db
    .select({ delivery: schema.webhookDeliveries, hook: schema.webhooks })
    .from(schema.webhookDeliveries)
    .innerJoin(schema.webhooks, eq(schema.webhooks.id, schema.webhookDeliveries.webhookId))
    .where(eq(schema.webhookDeliveries.id, deliveryId))
    .limit(1)
  if (!row || (row.delivery.status !== "pending" && !options.force)) return
  const retrying = row.delivery.status === "pending"

  const timestamp = String(Math.floor(Date.now() / 1000))
  const body = JSON.stringify({
    id: row.delivery.id,
    event: row.delivery.event,
    workspaceId: row.delivery.workspaceId,
    createdAt: row.delivery.createdAt.toISOString(),
    data: row.delivery.payload,
  })
  const secret = decryptJson<string>(row.hook.secret, "")
  const previousSecret =
    row.hook.previousSecret && row.hook.previousSecretExpiresAt && row.hook.previousSecretExpiresAt > new Date() ? decryptJson<string>(row.hook.previousSecret, "") || null : null
  const attempts = row.delivery.attempts + 1
  let status: number | null = null
  let error: string | null = null
  try {
    await assertPublicUrl(row.hook.url)
    const response = await fetch(row.hook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "RelayDesk-Webhooks/1.0",
        "X-RelayDesk-Event": row.delivery.event,
        "X-RelayDesk-Delivery": row.delivery.id,
        "X-RelayDesk-Timestamp": timestamp,
        ...webhookSignatureHeaders(secret, previousSecret, timestamp, body),
      },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    })
    status = response.status
    if (!response.ok) error = `Responded with ${response.status}`
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "Request failed"
  }

  const delivered = !error
  const giveUp = !delivered && (!retrying || attempts > RETRY_MINUTES.length)
  await db
    .update(schema.webhookDeliveries)
    .set({
      attempts,
      responseStatus: status,
      error,
      status: delivered ? "delivered" : giveUp ? "failed" : "pending",
      deliveredAt: delivered ? new Date() : null,
      nextAttemptAt: delivered || giveUp ? new Date() : new Date(Date.now() + RETRY_MINUTES[attempts - 1] * 60_000),
    })
    .where(eq(schema.webhookDeliveries.id, row.delivery.id))
  await db
    .update(schema.webhooks)
    .set({ lastStatus: status, lastError: error, lastDeliveredAt: delivered ? new Date() : row.hook.lastDeliveredAt })
    .where(eq(schema.webhooks.id, row.hook.id))
}

/** Retries deliveries that are due; called from the background tick. */
export async function retryDueWebhooks(workspaceId: string) {
  const due = await db
    .select({ id: schema.webhookDeliveries.id })
    .from(schema.webhookDeliveries)
    .where(
      and(
        eq(schema.webhookDeliveries.workspaceId, workspaceId),
        eq(schema.webhookDeliveries.status, "pending"),
        lte(schema.webhookDeliveries.nextAttemptAt, new Date()),
        sql`${schema.webhookDeliveries.attempts} > 0`
      )
    )
    .limit(50)
  for (const delivery of due) await attemptDelivery(delivery.id)
}
