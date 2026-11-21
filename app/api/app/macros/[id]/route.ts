import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { macroPatchSchema } from "@/lib/server/settings-schemas"
import { deleteMacro, saveMacro } from "@/lib/server/services/macros"

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const context = await agentContext(request)
  await saveMacro(context, (await params).id, await readJson(request, macroPatchSchema))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const context = await agentContext(request)
  await deleteMacro(context, (await params).id)
  return json({ ok: true })
})
