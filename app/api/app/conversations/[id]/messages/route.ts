import { z } from "zod"

import { CONVERSATION_STATUSES } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { postMessage } from "@/lib/server/services/conversations"
import { findVisibleConversation, listMessages } from "@/lib/server/services/queries"

export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id } = await params
  const url = new URL(request.url)
  return json(
    await listMessages(session, visible, id, {
      before: url.searchParams.get("before"),
      limit: Number(url.searchParams.get("limit") ?? 60),
    })
  )
})

const messageSchema = z.object({
  body: z.string().max(20_000).default(""),
  note: z.boolean().default(false),
  fileIds: z.array(z.uuid()).max(10).default([]),
  template: z
    .object({
      name: z.string().min(1).max(512),
      language: z.string().min(2).max(15),
      params: z.array(z.string().max(1024)).max(20).default([]),
      preview: z.string().max(4096),
    })
    .optional(),
  thenStatus: z.enum(CONVERSATION_STATUSES).exclude(["snoozed"]).optional(),
})

export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, visible, actor } = await agentContext(request)
  const { id } = await params
  const input = await readJson(request, messageSchema)
  const { conversation } = await findVisibleConversation(session, visible, id)
  const message = await postMessage({
    workspaceId: session.workspace.id,
    conversationId: conversation.id,
    actor,
    body: input.body,
    note: input.note,
    fileIds: input.fileIds,
    template: input.template,
    thenStatus: input.thenStatus,
  })
  return json(message, { status: 201 })
})
