import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { publishNow } from "@/lib/server/realtime/publish"
import { findVisibleConversation } from "@/lib/server/services/queries"

/**
 * Typing and viewing indicators. Teammates see who else is in the conversation (so two people
 * don't answer at once); the customer sees "typing…" only for replies, never for notes.
 */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, visible, me } = await agentContext(request)
  const { id } = await params
  const input = await readJson(request, z.object({ state: z.enum(["typing", "viewing", "idle"]), note: z.boolean().default(false) }))
  const { conversation, inbox } = await findVisibleConversation(session, visible, id)
  const events: Parameters<typeof publishNow>[1] = [
    {
      audience: "agents",
      type: "presence.conversation",
      inboxId: conversation.inboxId,
      payload: { conversationId: conversation.id, userId: me.id, name: me.name, state: input.state, note: input.note, at: Date.now() },
    },
  ]
  if (inbox.channel === "widget" && !input.note && input.state !== "viewing" && conversation.contactIdentityId) {
    events.push({
      audience: `visitor:${conversation.contactIdentityId}`,
      type: "typing",
      payload: { conversationId: conversation.id, typing: input.state === "typing", name: me.name.split(" ")[0] },
    })
  }
  await publishNow(session.workspace.id, events)
  return json({ ok: true })
})
