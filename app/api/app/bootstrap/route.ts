import { json, route } from "@/lib/server/api"
import { agentContext, bootstrap } from "@/lib/server/app-context"

export const GET = route(async (request) => {
  const context = await agentContext(request)
  return json(await bootstrap(context))
})
