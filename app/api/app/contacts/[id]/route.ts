import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { contactDetail, deleteContact, updateContact } from "@/lib/server/services/contacts"

export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  return json(await contactDetail(session, visible, (await params).id))
})

const patchSchema = z.object({
  name: z.string().max(120).optional(),
  email: z.email("Enter a valid email.").max(200).nullable().optional().or(z.literal("")),
  phone: z.string().max(30).nullable().optional(),
  identifier: z.string().trim().max(120).nullable().optional(),
  company: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  customAttributes: z.record(z.string().max(40), z.string().max(500)).optional(),
  blocked: z.boolean().optional(),
})

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const patch = await readJson(request, patchSchema)
  return json(await updateContact(session, visible, (await params).id, { ...patch, email: patch.email === "" ? null : patch.email }))
})

/** Deleting a customer removes their conversations too, so only admins may. */
export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteContact(session.workspace.id, (await params).id)
  return json({ ok: true })
})
