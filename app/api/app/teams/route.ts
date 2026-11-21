import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { teamSchema } from "@/lib/server/settings-schemas"
import { saveTeam } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveTeam(session.workspace.id, null, await readJson(request, teamSchema))
  return json({ id }, { status: 201 })
})
