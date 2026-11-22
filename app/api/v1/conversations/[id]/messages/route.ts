import { z } from "zod"

import { CONVERSATION_STATUSES } from "@/lib/shared/types"
import { parse, readJson } from "@/lib/server/api"
import { apiRoute, json, methodNotAllowed } from "@/lib/server/api-v1"
import { postMessage } from "@/lib/server/services/conversations"
import { findVisibleConversation, listMessages } from "@/lib/server/services/queries"

const LIMIT_HELP = "Use a whole number from 1 to 200."
const listParams = z.object({
  before: z.uuid({ error: "Use the id of a message in this conversation." }).optional(),
  limit: z.coerce.number({ error: LIMIT_HELP }).int(LIMIT_HELP).min(1, LIMIT_HELP).max(200, LIMIT_HELP).default(60),
})

/** The newest messages, oldest first; pass `before=<messageId>` for the ones before that. */
export const GET = apiRoute<{ id: string }>(async (request, api, { id }) => {
  const params = parse(listParams, Object.fromEntries(new URL(request.url).searchParams))
  return json(await listMessages(api.viewer, api.visible, id, { before: params.before, limit: params.limit }))
}, { resource: "conversations" })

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
}, { resource: "conversations" })

// Anything else gets a JSON 405 with an Allow header, like every other API error.
const notAllowed = methodNotAllowed(["GET", "POST"])
export const PUT = notAllowed
export const PATCH = notAllowed
export const DELETE = notAllowed
