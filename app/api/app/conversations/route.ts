import { z } from "zod"

import { CONVERSATION_STATUSES, PRIORITIES } from "@/lib/shared/types"
import { badRequest, json, notFound, parse, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { postMessage, startConversation } from "@/lib/server/services/conversations"
import { getInbox } from "@/lib/server/services/inboxes"
import { listConversations } from "@/lib/server/services/queries"

const filters = z.object({
  view: z.enum(["mine", "unassigned", "all", "mentions"]).default("all"),
  status: z.enum([...CONVERSATION_STATUSES, "all"]).default("open"),
  inbox: z.uuid().optional(),
  team: z.uuid().optional(),
  label: z.uuid().optional(),
  q: z.string().max(200).optional(),
  unread: z.enum(["true", "false"]).optional(),
  priority: z.enum(PRIORITIES).optional(),
  sort: z.enum(["newest", "oldest", "waiting", "priority"]).default("newest"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
})

export const GET = route(async (request) => {
  const { session, visible } = await agentContext(request)
  const params = parse(filters, Object.fromEntries(new URL(request.url).searchParams))
  return json(
    await listConversations(session, visible, {
      view: params.view,
      status: params.status,
      inboxId: params.inbox,
      teamId: params.team,
      labelId: params.label,
      q: params.q,
      unread: params.unread === "true",
      priority: params.priority,
      sort: params.sort,
      page: params.page,
      pageSize: params.pageSize,
    })
  )
})

const startSchema = z.object({
  inboxId: z.uuid(),
  to: z.string().trim().min(3, "Who should this go to?").max(200),
  name: z.string().trim().max(120).optional(),
  subject: z.string().trim().max(250).default(""),
  body: z.string().max(20_000).default(""),
  fileIds: z.array(z.uuid()).max(10).default([]),
  template: z
    .object({
      name: z.string().min(1).max(512),
      language: z.string().min(2).max(15),
      params: z.array(z.string().max(1024)).max(20).default([]),
      preview: z.string().max(4096),
    })
    .optional(),
})

/** Starts a conversation from our side: an email, or a WhatsApp template message. */
export const POST = route(async (request) => {
  const { session, visible, me } = await agentContext(request)
  const input = await readJson(request, startSchema)
  const inbox = await getInbox(session.workspace.id, input.inboxId)
  if (!inbox || (session.role !== "admin" && !visible.includes(inbox.id))) throw notFound("That inbox")
  if (inbox.channel === "email") {
    if (!input.subject) throw badRequest("Add a subject.", { subject: "Add a subject." })
    if (!input.body.trim() && !input.fileIds.length) throw badRequest("Write your message.", { body: "Write your message." })
  }
  if (inbox.channel === "whatsapp" && !input.template) {
    throw badRequest("WhatsApp only lets businesses start a conversation with an approved template.")
  }
  if (input.template && inbox.channel !== "whatsapp") throw badRequest("Templates are only for WhatsApp inboxes.")
  const actor = { kind: "user" as const, member: me }
  const started = await startConversation({
    workspaceId: session.workspace.id,
    actor,
    inbox,
    to: { address: input.to, name: input.name },
    subject: input.subject,
  })
  await postMessage({
    workspaceId: session.workspace.id,
    conversationId: started.id,
    actor,
    body: input.body,
    fileIds: input.fileIds,
    template: input.template,
  })
  return json(started, { status: 201 })
})
