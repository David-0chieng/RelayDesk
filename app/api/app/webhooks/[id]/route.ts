import { badRequest, json, notFound, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"
import { webhookSchema } from "@/lib/server/settings-schemas"
import { deleteWebhook, saveWebhook } from "@/lib/server/services/admin"
import { sendTestDelivery } from "@/lib/server/services/webhooks"


export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.webhooks)
  await saveWebhook(session.workspace.id, (await params).id, await readJson(request, webhookSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteWebhook(session.workspace.id, (await params).id)
  return json({ ok: true })
})

/** Sends a test event to this webhook now and reports what the endpoint answered. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.webhooks)
  const result = await sendTestDelivery(session.workspace.id, (await params).id)
  if (!result) throw notFound("That webhook")
  if (!result.delivered) throw badRequest(`The test didn't go through: ${result.error ?? "no response"}. We'll keep retrying for a while.`)
  return json(result)
})
