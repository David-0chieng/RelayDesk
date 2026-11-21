import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { webhookRollSchema } from "@/lib/server/settings-schemas"
import { rollWebhookSecret } from "@/lib/server/services/developer"

/** A new signing secret; with keepOldForHours, deliveries are signed with both until then. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const { keepOldForHours } = await readJson(request, webhookRollSchema)
  return json(await rollWebhookSecret(session.workspace.id, (await params).id, keepOldForHours))
})
