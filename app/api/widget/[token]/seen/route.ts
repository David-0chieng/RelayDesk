import { and, eq, inArray } from "drizzle-orm"
import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { db, schema } from "@/lib/server/db"
import { updateMessageStatus } from "@/lib/server/services/conversations"
import { latestVisitorConversation, visitorIdentity } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

/** The visitor has the chat open: our replies so far count as read. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const data = await readJson(request, z.object({ visitorToken: z.string().max(1000) }))
  const { inbox, visitorId } = await widgetContext(token, data.visitorToken, { key: "seen", perMinute: 30 })
  const identity = await visitorIdentity(inbox.id, visitorId)
  const conversation = identity ? await latestVisitorConversation(identity.identityId) : null
  if (!conversation) return json({ ok: true })
  await db.update(schema.conversations).set({ contactLastSeenAt: new Date() }).where(eq(schema.conversations.id, conversation.id))
  const unread = await db
    .select({ id: schema.messages.id })
    .from(schema.messages)
    .where(
      and(
        eq(schema.messages.conversationId, conversation.id),
        eq(schema.messages.type, "outgoing"),
        inArray(schema.messages.status, ["sent", "delivered"])
      )
    )
    .limit(50)
  for (const message of unread) await updateMessageStatus(inbox.workspaceId, message.id, { status: "read" })
  return json({ ok: true })
})
