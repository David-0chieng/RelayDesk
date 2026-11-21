import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { addNote } from "@/lib/server/services/contacts"

export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { body } = await readJson(request, z.object({ body: z.string().max(5000) }))
  return json(await addNote(session, visible, (await params).id, body), { status: 201 })
})
