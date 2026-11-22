import { z } from "zod"

import { parse, readJson } from "@/lib/server/api"
import { apiRoute, json, methodNotAllowed } from "@/lib/server/api-v1"
import { createContact, listContacts } from "@/lib/server/services/contacts"

const listParams = z.object({
  q: z.string().max(200).optional(),
  identifier: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().min(1).max(200).optional(),
  sort: z.enum(["recent", "name", "newest"]).default("recent"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
})

/** Search by name, email, phone or company with `q`; find one customer with `identifier` or `email`. */
export const GET = apiRoute(async (request, api) => {
  const params = parse(listParams, Object.fromEntries(new URL(request.url).searchParams))
  return json(await listContacts(api.viewer, api.visible, params))
}, { resource: "contacts" })

export const POST = apiRoute(async (request, api) => {
  const input = await readJson(
    request,
    z.object({
      name: z.string().trim().min(1, "Enter a name.").max(120),
      email: z.email("Enter a valid email.").max(200).optional().or(z.literal("")),
      phone: z.string().max(30).optional(),
      identifier: z.string().trim().max(120).optional(),
      company: z.string().max(120).optional(),
      location: z.string().max(120).optional(),
      customAttributes: z.record(z.string().max(40), z.string().max(500)).optional(),
    })
  )
  return json(await createContact(api.viewer.workspace.id, { ...input, email: input.email || null }), { status: 201 })
}, { resource: "contacts" })

// Anything else gets a JSON 405 with an Allow header, like every other API error.
const notAllowed = methodNotAllowed(["GET", "POST"])
export const PUT = notAllowed
export const PATCH = notAllowed
export const DELETE = notAllowed
