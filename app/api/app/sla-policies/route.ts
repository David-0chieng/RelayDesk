import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { slaSchema } from "@/lib/server/settings-schemas"
import { saveSlaPolicy } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveSlaPolicy(session.workspace.id, null, await readJson(request, slaSchema))
  return json({ id }, { status: 201 })
})
