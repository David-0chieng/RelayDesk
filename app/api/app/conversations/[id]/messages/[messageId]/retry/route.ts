import { and, eq } from "drizzle-orm"

import { badRequest, json, notFound, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { deliverMessage } from "@/lib/server/channels/dispatch"
import { db, schema } from "@/lib/server/db"
import { findVisibleConversation } from "@/lib/server/services/queries"

/** Tries a failed outgoing message again. */
export const POST = route<{ id: string; messageId: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id, messageId } = await params
  const { conversation } = await findVisibleConversation(session, visible, id)
  const [message] = await db
    .update(schema.messages)
    .set({ status: "pending", error: null })
    .where(
      and(
        eq(schema.messages.id, messageId),
        eq(schema.messages.conversationId, conversation.id),
        eq(schema.messages.type, "outgoing"),
        eq(schema.messages.status, "failed")
      )
    )
    .returning({ id: schema.messages.id })
  if (!message) {
    const [exists] = await db.select({ id: schema.messages.id }).from(schema.messages).where(eq(schema.messages.id, messageId))
    if (!exists) throw notFound("That message")
    throw badRequest("Only failed messages can be sent again.")
  }
  await deliverMessage(message.id)
  const [after] = await db
    .select({ status: schema.messages.status, error: schema.messages.error })
    .from(schema.messages)
    .where(eq(schema.messages.id, message.id))
  return json(after)
})
