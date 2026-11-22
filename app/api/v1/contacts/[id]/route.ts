import { z } from "zod"

import { readJson } from "@/lib/server/api"
import { apiRoute, json, methodNotAllowed } from "@/lib/server/api-v1"
import { contactDetail, deleteContact, updateContact } from "@/lib/server/services/contacts"

export const GET = apiRoute<{ id: string }>(async (_request, api, { id }) => json(await contactDetail(api.viewer, api.visible, id)), { resource: "contacts" })

const patchSchema = z
  .object({
    name: z.string().max(120).optional(),
    email: z.email("Enter a valid email.").max(200).nullable().optional().or(z.literal("")),
    phone: z.string().max(30).nullable().optional(),
    identifier: z.string().trim().max(120).nullable().optional(),
    company: z.string().max(120).optional(),
    location: z.string().max(120).optional(),
    customAttributes: z.record(z.string().max(40), z.string().max(500)).optional(),
    blocked: z.boolean().optional(),
  })
  .strict()

export const PATCH = apiRoute<{ id: string }>(async (request, api, { id }) => {
  const patch = await readJson(request, patchSchema)
  return json(await updateContact(api.viewer, api.visible, id, { ...patch, email: patch.email === "" ? null : patch.email }))
}, { resource: "contacts" })

/** Deletes the customer and their conversations, e.g. for a data deletion request. */
export const DELETE = apiRoute<{ id: string }>(async (_request, api, { id }) => {
  await deleteContact(api.viewer.workspace.id, id)
  return json({ deleted: true })
}, { resource: "contacts" })

// Anything else gets a JSON 405 with an Allow header, like every other API error.
const notAllowed = methodNotAllowed(["GET", "PATCH", "DELETE"])
export const POST = notAllowed
export const PUT = notAllowed
