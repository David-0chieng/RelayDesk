import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { slaSchema } from "@/lib/server/settings-schemas"
import { deleteSlaPolicy, saveSlaPolicy } from "@/lib/server/services/admin"


export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await saveSlaPolicy(session.workspace.id, (await params).id, await readJson(request, slaSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteSlaPolicy(session.workspace.id, (await params).id)
  return json({ ok: true })
})
