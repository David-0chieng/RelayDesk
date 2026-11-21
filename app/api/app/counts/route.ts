import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { folderCounts } from "@/lib/server/services/queries"

export const GET = route(async (request) => {
  const { session, visible } = await agentContext(request)
  return json(await folderCounts(session, visible))
})
