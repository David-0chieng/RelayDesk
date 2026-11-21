import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"
import { resendWebhookDelivery } from "@/lib/server/services/developer"

/** Sends one delivery again now and returns how it went. */
export const POST = route<{ id: string; deliveryId: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.webhooks)
  const { id, deliveryId } = await params
  return json(await resendWebhookDelivery(session.workspace.id, id, deliveryId))
})
