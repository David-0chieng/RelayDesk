import { z } from "zod"

import { CONVERSATION_STATUSES, PRIORITIES } from "@/lib/shared/types"
import { badRequest, notFound, parse, readJson } from "@/lib/server/api"
import { apiRoute, json, methodNotAllowed } from "@/lib/server/api-v1"
import { ingestIncoming, postMessage, startConversation } from "@/lib/server/services/conversations"
import { getInbox } from "@/lib/server/services/inboxes"
import { getConversation, listConversations } from "@/lib/server/services/queries"

const listParams = z.object({
  status: z.enum([...CONVERSATION_STATUSES, "all"]).default("all"),
  view: z.enum(["all", "unassigned"]).default("all"),
  inbox: z.uuid().optional(),
  team: z.uuid().optional(),
  label: z.uuid().optional(),
  priority: z.enum(PRIORITIES).optional(),
  q: z.string().max(200).optional(),
  sort: z.enum(["newest", "oldest", "waiting", "priority"]).default("newest"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
})

export const GET = apiRoute(async (request, api) => {
  const params = parse(listParams, Object.fromEntries(new URL(request.url).searchParams))
  return json(
    await listConversations(api.viewer, api.visible, {
      view: params.view,
      status: params.status,
      inboxId: params.inbox,
      teamId: params.team,
      labelId: params.label,
      priority: params.priority,
      q: params.q,
      sort: params.sort,
      page: params.page,
      pageSize: params.pageSize,
    })
  )
}, { resource: "conversations" })

const template = z.object({
  name: z.string().min(1).max(512),
  language: z.string().min(2).max(15),
  params: z.array(z.string().max(1024)).max(20).default([]),
  preview: z.string().max(4096),
})

// Without a direction, a new conversation is one we start.
const withDirection = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? { direction: "outgoing", ...value } : value)

const createSchema = z.preprocess(withDirection, z.discriminatedUnion("direction", [
  // We write first: an email, or a WhatsApp template.
  z.object({
    direction: z.literal("outgoing"),
    inboxId: z.uuid(),
    to: z.string().trim().min(3).max(200),
    name: z.string().trim().max(120).optional(),
    subject: z.string().trim().max(250).default(""),
    body: z.string().max(20_000).default(""),
    template: template.optional(),
    authorId: z.uuid().optional(),
  }),
  // The customer wrote to us somewhere else (a contact form, say). Replies go out by email.
  z.object({
    direction: z.literal("incoming"),
    inboxId: z.uuid(),
    from: z.object({ email: z.email().max(200), name: z.string().trim().max(120).optional() }),
    subject: z.string().trim().max(250).default(""),
    body: z.string().trim().min(1, "Add the customer's message.").max(50_000),
  }),
]))

export const POST = apiRoute(async (request, api) => {
  const input = await readJson(request, createSchema)
  const workspaceId = api.viewer.workspace.id
  const inbox = await getInbox(workspaceId, input.inboxId)
  if (!inbox) throw notFound("That inbox")

  if (input.direction === "incoming") {
    if (inbox.channel !== "email") throw badRequest("Incoming conversations can only be added to email inboxes, so replies can reach the customer.")
    if (!inbox.enabled) throw badRequest("This inbox is turned off.")
    const result = await ingestIncoming({
      workspaceId,
      inbox,
      sourceId: input.from.email.toLowerCase(),
      contact: { name: input.from.name ?? null, email: input.from.email },
      body: input.body,
      attributes: { source: "api", apiKey: api.key.name },
      mode: "new",
      subject: input.subject || "(no subject)",
    })
    return json(await getConversation(api.viewer, api.visible, result.conversationId), { status: 201 })
  }

  if (inbox.channel === "email") {
    if (!input.subject) throw badRequest("Add a subject.", { subject: "Required for email." })
    if (!input.body.trim()) throw badRequest("Add the message body.", { body: "Required." })
  }
  if (inbox.channel === "whatsapp" && !input.template) throw badRequest("WhatsApp only lets businesses start a conversation with an approved template.")
  if (input.template && inbox.channel !== "whatsapp") throw badRequest("Templates are only for WhatsApp inboxes.", { template: "Only for WhatsApp." })
  const actor = await api.actorFor(input.authorId, inbox.id)
  const started = await startConversation({ workspaceId, actor, inbox, to: { address: input.to, name: input.name }, subject: input.subject })
  await postMessage({
    workspaceId,
    conversationId: started.id,
    actor,
    body: input.body,
    template: input.template,
    attributes: actor.kind === "system" ? { apiKey: api.key.name } : undefined,
  })
  return json(await getConversation(api.viewer, api.visible, started.id), { status: 201 })
}, { resource: "conversations" })

// Anything else gets a JSON 405 with an Allow header, like every other API error.
const notAllowed = methodNotAllowed(["GET", "POST"])
export const PUT = notAllowed
export const PATCH = notAllowed
export const DELETE = notAllowed
