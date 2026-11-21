import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { webhookSchema } from "@/lib/server/settings-schemas"
import { saveWebhook } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  return json(await saveWebhook(session.workspace.id, null, await readJson(request, webhookSchema)), { status: 201 })
})
