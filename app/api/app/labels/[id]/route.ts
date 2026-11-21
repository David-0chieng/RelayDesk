import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { labelSchema } from "@/lib/server/settings-schemas"
import { deleteLabel, saveLabel } from "@/lib/server/services/admin"


export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await saveLabel(session.workspace.id, (await params).id, await readJson(request, labelSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteLabel(session.workspace.id, (await params).id)
  return json({ ok: true })
})
