import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { apiKeyRollSchema } from "@/lib/server/settings-schemas"
import { rollApiKey } from "@/lib/server/services/developer"

/** Replaces the key with a new secret; the old one keeps working for the chosen number of hours. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, me } = await agentContext(request, { admin: true })
  const { keepOldForHours } = await readJson(request, apiKeyRollSchema)
  return json(await rollApiKey(session.workspace.id, me.id, (await params).id, keepOldForHours), { status: 201 })
})
