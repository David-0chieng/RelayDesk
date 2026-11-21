import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { apiKeyUpdateSchema } from "@/lib/server/settings-schemas"
import { revokeApiKey, updateApiKey } from "@/lib/server/services/developer"

/** Rename a key or change its permissions. */
export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  return json(await updateApiKey(session.workspace.id, (await params).id, await readJson(request, apiKeyUpdateSchema)))
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await revokeApiKey(session.workspace.id, (await params).id)
  return json({ ok: true })
})
