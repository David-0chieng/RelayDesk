import "server-only"

import { and, asc, gt, inArray, or, eq, type SQL } from "drizzle-orm"

import { db, schema } from "../db"

export interface StoredEvent {
  id: number
  workspaceId: string
  audience: string
  type: string
  inboxId: string | null
  payload: Record<string, unknown>
  createdAt: Date
}

export interface Subscriber {
  workspaceId: string
  /** Last event id this subscriber has seen. */
  cursor: number
  accepts(event: StoredEvent): boolean
  deliver(event: StoredEvent): void
}

const POLL_MS = 1000
const BATCH = 500

/**
 * One poller per server instance tails the event log for every workspace that has an open
 * stream on this instance, then fans events out in memory. Instances never talk to each other;
 * the database is the shared channel.
 */
class Hub {
  private subscribers = new Set<Subscriber>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private polling = false
  private nudged = false

  subscribe(subscriber: Subscriber) {
    this.subscribers.add(subscriber)
    this.schedule(0)
    return () => {
      this.subscribers.delete(subscriber)
      if (!this.subscribers.size && this.timer) {
        clearTimeout(this.timer)
        this.timer = null
      }
    }
  }

  /** Something was just published on this instance: poll right away instead of waiting. */
  nudge() {
    if (!this.subscribers.size) return
    if (this.polling) this.nudged = true
    else this.schedule(25)
  }

  private schedule(delay: number) {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.poll(), delay)
  }

  private async poll() {
    this.timer = null
    if (!this.subscribers.size) return
    this.polling = true
    let more = false
    try {
      const cursors = new Map<string, number>()
      for (const subscriber of this.subscribers) {
        const current = cursors.get(subscriber.workspaceId)
        if (current === undefined || subscriber.cursor < current) cursors.set(subscriber.workspaceId, subscriber.cursor)
      }
      const conditions: SQL[] = []
      for (const [workspaceId, cursor] of cursors) {
        conditions.push(and(eq(schema.events.workspaceId, workspaceId), gt(schema.events.id, cursor))!)
      }
      const rows = (await db
        .select()
        .from(schema.events)
        .where(conditions.length === 1 ? conditions[0] : or(...conditions))
        .orderBy(asc(schema.events.id))
        .limit(BATCH)) as StoredEvent[]
      more = rows.length === BATCH

      for (const event of rows) {
        for (const subscriber of this.subscribers) {
          if (subscriber.workspaceId !== event.workspaceId || event.id <= subscriber.cursor) continue
          subscriber.cursor = event.id
          if (subscriber.accepts(event)) {
            try {
              subscriber.deliver(event)
            } catch {
              // A closed stream; it unsubscribes itself.
            }
          }
        }
      }
    } catch (error) {
      console.error("[realtime] poll failed:", error instanceof Error ? error.message : error)
    } finally {
      this.polling = false
      if (this.subscribers.size) {
        const again = this.nudged || more
        this.nudged = false
        this.schedule(again ? 0 : POLL_MS)
      }
    }
  }
}

const globalForHub = globalThis as unknown as { relaydeskHub?: Hub }
export const hub = () => (globalForHub.relaydeskHub ??= new Hub())

export async function eventsAfter(workspaceIds: string[], cursor: number) {
  return db
    .select()
    .from(schema.events)
    .where(and(inArray(schema.events.workspaceId, workspaceIds), gt(schema.events.id, cursor)))
    .orderBy(asc(schema.events.id))
    .limit(BATCH)
}
