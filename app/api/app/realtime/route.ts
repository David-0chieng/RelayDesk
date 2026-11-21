import { and, eq } from "drizzle-orm"

import { route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { db, schema } from "@/lib/server/db"
import { latestEventId } from "@/lib/server/realtime/publish"
import { eventStream, startCursor } from "@/lib/server/realtime/stream"
import { maybeRunTick } from "@/lib/server/services/tick"
import { visibleInboxIds } from "@/lib/server/services/context"

export const dynamic = "force-dynamic"
// Vercel's default limit; the stream closes a little before it and the browser reconnects.
export const maxDuration = 300

/** The dashboard's live updates, as Server-Sent Events. */
export const GET = route(async (request) => {
  const { session } = await agentContext(request)
  const workspaceId = session.workspace.id
  const userId = session.user.id
  const cursor = startCursor(request) ?? (await latestEventId(workspaceId))
  let visible = new Set(await visibleInboxIds(session))
  let refreshedAt = Date.now()
  const markSeen = () =>
    db
      .update(schema.memberships)
      .set({ lastSeenAt: new Date() })
      .where(and(eq(schema.memberships.workspaceId, workspaceId), eq(schema.memberships.userId, userId)))
  // Online from the moment the dashboard connects, not from the first heartbeat.
  await markSeen()

  return eventStream({
    request,
    workspaceId,
    cursor,
    accepts(event) {
      if (event.audience === `user:${userId}`) return true
      if (event.audience !== "agents") return false
      return session.role === "admin" || !event.inboxId || visible.has(event.inboxId)
    },
    async tick() {
      // Presence: being connected is what makes someone "online" for auto-assignment.
      await markSeen()
      if (Date.now() - refreshedAt > 60_000) {
        visible = new Set(await visibleInboxIds(session))
        refreshedAt = Date.now()
      }
      // Background work (snooze wake-ups, SLA checks, email sync, webhook retries) runs while
      // anyone is connected; a database lease keeps it to one instance per workspace.
      await maybeRunTick(workspaceId)
    },
  })
})
