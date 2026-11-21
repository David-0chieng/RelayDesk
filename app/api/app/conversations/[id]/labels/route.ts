import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { setConversationLabels } from "@/lib/server/services/conversations"
import { findVisibleConversation, getConversation } from "@/lib/server/services/queries"

export const PUT = route<{ id: string }>(async (request, { params }) => {
  const { session, visible, actor } = await agentContext(request)
  const { id } = await params
  const { labelIds } = await readJson(request, z.object({ labelIds: z.array(z.uuid()).max(50) }))
  const { conversation } = await findVisibleConversation(session, visible, id)
  await setConversationLabels({ workspaceId: session.workspace.id, conversationId: conversation.id, actor, labelIds })
  return json(await getConversation(session, visible, conversation.id))
})
