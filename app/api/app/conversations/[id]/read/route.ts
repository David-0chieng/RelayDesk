import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { markConversationRead, markConversationUnread } from "@/lib/server/services/conversations"
import { defer } from "@/lib/server/services/defer"
import { findVisibleConversation } from "@/lib/server/services/queries"

/** An agent opened the conversation. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id } = await params
  const { conversation, inbox } = await findVisibleConversation(session, visible, id)
  const hadUnread = conversation.unreadCount > 0
  await markConversationRead(session.workspace.id, conversation.id)
  // The demo's WhatsApp number isn't real, so there's nobody to send blue ticks to.
  if (hadUnread && inbox.channel === "whatsapp" && !session.workspace.demo) {
    defer(async () => (await import("@/lib/server/channels/whatsapp")).markWhatsAppRead(inbox, conversation.id))
  }
  return json({ ok: true })
})

/** "Mark as unread". */
export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id } = await params
  const { conversation } = await findVisibleConversation(session, visible, id)
  await markConversationUnread(session.workspace.id, conversation.id)
  return json({ ok: true })
})
