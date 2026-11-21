import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { teamSchema } from "@/lib/server/settings-schemas"
import { deleteTeam, saveTeam } from "@/lib/server/services/admin"


export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await saveTeam(session.workspace.id, (await params).id, await readJson(request, teamSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteTeam(session.workspace.id, (await params).id)
  return json({ ok: true })
})
