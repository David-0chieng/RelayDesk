import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { apiKeyCreateSchema } from "@/lib/server/settings-schemas"
import { createApiKey } from "@/lib/server/services/developer"

/** Makes a key; the response holds the secret, which is never shown again. */
export const POST = route(async (request) => {
  const { session, me } = await agentContext(request, { admin: true })
  const input = await readJson(request, apiKeyCreateSchema)
  return json(await createApiKey(session.workspace.id, me.id, input), { status: 201 })
})
