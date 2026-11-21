import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { categorySchema } from "@/lib/server/settings-schemas"
import { listCategories, saveCategory } from "@/lib/server/services/help-center"

export const GET = route(async (request) => {
  const { session } = await agentContext(request)
  return json(await listCategories(session.workspace.id))
})

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveCategory(session.workspace.id, null, await readJson(request, categorySchema))
  return json({ id }, { status: 201 })
})
