import { z } from "zod"

import { json, notFound, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { deleteInbox, getInbox, inboxAdminView, updateInbox } from "@/lib/server/services/inboxes"

export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const inbox = await getInbox(session.workspace.id, (await params).id)
  if (!inbox) throw notFound("That inbox")
  return json(await inboxAdminView(inbox))
})

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const input = await readJson(
    request,
    z.object({
      name: z.string().max(80).optional(),
      enabled: z.boolean().optional(),
      autoAssign: z.boolean().optional(),
      teamId: z.uuid().nullable().optional(),
      memberIds: z.array(z.uuid()).max(500).optional(),
      form: z.record(z.string(), z.unknown()).optional(),
    })
  )
  await updateInbox(session.workspace.id, (await params).id, input)
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteInbox(session.workspace.id, (await params).id)
  return json({ ok: true })
})
