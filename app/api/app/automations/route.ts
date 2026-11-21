import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { ruleSchema } from "@/lib/server/settings-schemas"
import { saveAutomationRule } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  await saveAutomationRule(session.workspace.id, null, await readJson(request, ruleSchema))
  return json({ ok: true }, { status: 201 })
})
