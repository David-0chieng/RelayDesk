import { z } from "zod"

import { CONVERSATION_STATUSES } from "@/lib/shared/types"
import { readJson } from "@/lib/server/api"
import { apiRoute, json } from "@/lib/server/api-v1"
import { postMessage } from "@/lib/server/services/conversations"
import { findVisibleConversation, listMessages } from "@/lib/server/services/queries"

/** Newest messages first page; pass `before=<messageId>` for older ones. */
export const GET = apiRoute<{ id: string }>(async (request, api, { id }) => {
  const url = new URL(request.url)
  return json(await listMessages(api.viewer, api.visible, id, { before: url.searchParams.get("before"), limit: Number(url.searchParams.get("limit") ?? 60) }))
})

const messageSchema = z.object({
  body: z.string().trim().min(1, "Add the message body.").max(20_000),
  /** A private note for the team instead of a reply to the customer. */
  private: z.boolean().default(false),
  authorId: z.uuid().optional(),
  /** Set the conversation's status in the same step, e.g. "resolved". */
  status: z.enum(CONVERSATION_STATUSES).exclude(["snoozed"]).optional(),
  template: z
    .object({
      name: z.string().min(1).max(512),
      language: z.string().min(2).max(15),
      params: z.array(z.string().max(1024)).max(20).default([]),
      preview: z.string().max(4096),
    })
    .optional(),
})

export const POST = apiRoute<{ id: string }>(async (request, api, { id }) => {
  const input = await readJson(request, messageSchema)
  const { conversation } = await findVisibleConversation(api.viewer, api.visible, id)
  const actor = await api.actorFor(input.authorId, conversation.inboxId)
  const message = await postMessage({
    workspaceId: api.viewer.workspace.id,
    conversationId: conversation.id,
    actor,
    body: input.body,
    note: input.private,
    template: input.template,
    thenStatus: input.status,
    attributes: actor.kind === "system" ? { apiKey: api.key.name } : undefined,
  })
  return json(message, { status: 201 })
})
