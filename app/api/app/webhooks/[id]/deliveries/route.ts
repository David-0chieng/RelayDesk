import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { listWebhookDeliveries } from "@/lib/server/services/developer"

/** Recent deliveries to this webhook; ?failed=1 leaves out the ones that went through. */
export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const failedOnly = new URL(request.url).searchParams.get("failed") === "1"
  return json(await listWebhookDeliveries(session.workspace.id, (await params).id, { failedOnly }))
})
