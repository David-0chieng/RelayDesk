import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { publishNow } from "@/lib/server/realtime/publish"
import { latestVisitorConversation, visitorIdentity } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

/** "Visitor is typing…" for the agents in the conversation. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const data = await readJson(request, z.object({ visitorToken: z.string().max(1000), typing: z.boolean() }))
  const { inbox, visitorId } = await widgetContext(token, data.visitorToken, { key: "typing", perMinute: 60 })
  const identity = await visitorIdentity(inbox.id, visitorId)
  const conversation = identity ? await latestVisitorConversation(identity.identityId) : null
  if (!conversation || conversation.status === "resolved") return json({ ok: true })
  await publishNow(inbox.workspaceId, [
    {
      audience: "agents",
      type: "presence.contact",
      inboxId: inbox.id,
      payload: { conversationId: conversation.id, typing: data.typing, at: Date.now() },
    },
  ])
  return json({ ok: true })
})
