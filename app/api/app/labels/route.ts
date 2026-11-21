import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { labelSchema } from "@/lib/server/settings-schemas"
import { saveLabel } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveLabel(session.workspace.id, null, await readJson(request, labelSchema))
  return json({ id }, { status: 201 })
})
