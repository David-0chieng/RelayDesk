import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { cannedSchema } from "@/lib/server/settings-schemas"
import { saveCannedResponse } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveCannedResponse(session.workspace.id, null, await readJson(request, cannedSchema))
  return json({ id }, { status: 201 })
})
