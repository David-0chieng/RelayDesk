import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { revokeInvite } from "@/lib/server/services/admin"

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await revokeInvite(session.workspace.id, (await params).id)
  return json({ ok: true })
})
