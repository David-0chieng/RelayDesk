import "server-only"

import { sql } from "drizzle-orm"

import { db, schema, type Tx } from "../db"
import { hub } from "./hub"

/** `visitor:<contact identity id>` reaches one website visitor's chat widget, never the whole contact. */
export type Audience = "agents" | `user:${string}` | `visitor:${string}`

export interface EventInput {
  audience: Audience
  type: string
  /** Agents only receive events for inboxes they can see. */
  inboxId?: string | null
  payload: Record<string, unknown>
}

/**
 * Appends events to the log inside the caller's transaction. Call it last in the transaction:
 * the per-workspace advisory lock makes ids commit in order (so a reader that has seen id N
 * never later finds a smaller one), and it's held until commit.
 */
export async function publish(tx: Tx, workspaceId: string, events: EventInput[]) {
  if (!events.length) return
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${workspaceId}::text, 1))`)
  await tx.insert(schema.events).values(
    events.map((event) => ({
      workspaceId,
      audience: event.audience,
      type: event.type,
      inboxId: event.inboxId ?? null,
      payload: event.payload,
    }))
  )
  hub().nudge()
}

/** Publishes outside an existing transaction. */
export async function publishNow(workspaceId: string, events: EventInput[]) {
  if (!events.length) return
  await db.transaction((tx) => publish(tx, workspaceId, events))
}

/** Id of the newest event, so a client that just loaded data can stream from there. */
export async function latestEventId(workspaceId: string): Promise<number> {
  const result = await db.execute<{ id: string | null }>(
    sql`select max(id)::text as id from events where workspace_id = ${workspaceId}`
  )
  return Number(result.rows[0]?.id ?? 0)
}
