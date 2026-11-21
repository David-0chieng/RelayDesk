import { z } from "zod"

import { CONVERSATION_STATUSES, PRIORITIES } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { updateConversation } from "@/lib/server/services/conversations"
import { findVisibleConversation, getConversation } from "@/lib/server/services/queries"

export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id } = await params
  return json(await getConversation(session, visible, id))
})

const patchSchema = z
  .object({
    status: z.enum(CONVERSATION_STATUSES).optional(),
    snoozedUntil: z.iso.datetime({ offset: true }).nullable().optional(),
    priority: z.enum(PRIORITIES).optional(),
    assigneeId: z.uuid().nullable().optional(),
    teamId: z.uuid().nullable().optional(),
    muted: z.boolean().optional(),
    slaPolicyId: z.uuid().nullable().optional(),
  })
  .strict()

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session, visible, actor } = await agentContext(request)
  const { id } = await params
  const patch = await readJson(request, patchSchema)
  const { conversation } = await findVisibleConversation(session, visible, id)
  await updateConversation({ workspaceId: session.workspace.id, conversationId: conversation.id, actor, patch })
  return json(await getConversation(session, visible, conversation.id))
})
