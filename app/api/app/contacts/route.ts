import { z } from "zod"

import { json, parse, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { createContact, listContacts } from "@/lib/server/services/contacts"

const listParams = z.object({
  q: z.string().max(200).optional(),
  sort: z.enum(["recent", "name", "newest"]).default("recent"),
  blocked: z.enum(["true", "false"]).optional(),
  waiting: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(25),
})

export const GET = route(async (request) => {
  const { session, visible } = await agentContext(request)
  const params = parse(listParams, Object.fromEntries(new URL(request.url).searchParams))
  return json(
    await listContacts(session, visible, {
      q: params.q,
      sort: params.sort,
      page: params.page,
      pageSize: params.pageSize,
      blocked: params.blocked === undefined ? undefined : params.blocked === "true",
      waiting: params.waiting === "true",
    })
  )
})

export const POST = route(async (request) => {
  const { session } = await agentContext(request)
  const input = await readJson(
    request,
    z.object({
      name: z.string().trim().min(1, "Enter a name.").max(120),
      email: z.email("Enter a valid email.").max(200).optional().or(z.literal("")),
      phone: z.string().max(30).optional(),
      company: z.string().max(120).optional(),
      location: z.string().max(120).optional(),
    })
  )
  return json(await createContact(session.workspace.id, { ...input, email: input.email || null }), { status: 201 })
})
