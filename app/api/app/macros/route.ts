import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { macroSchema } from "@/lib/server/settings-schemas"
import { listMacros, saveMacro } from "@/lib/server/services/macros"

export const GET = route(async (request) => {
  const { session, me } = await agentContext(request)
  return json(await listMacros(session.workspace.id, me.id))
})

/** Anyone can make personal macros; shared ones are for admins. */
export const POST = route(async (request) => {
  const context = await agentContext(request)
  const id = await saveMacro(context, null, await readJson(request, macroSchema))
  return json({ id }, { status: 201 })
})
