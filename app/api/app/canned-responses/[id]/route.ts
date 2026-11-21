import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { cannedSchema } from "@/lib/server/settings-schemas"
import { deleteCannedResponse, saveCannedResponse } from "@/lib/server/services/admin"


export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await saveCannedResponse(session.workspace.id, (await params).id, await readJson(request, cannedSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteCannedResponse(session.workspace.id, (await params).id)
  return json({ ok: true })
})
