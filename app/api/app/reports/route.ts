import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { reportScope } from "@/lib/server/report-params"
import { teamReport } from "@/lib/server/services/analytics"

export const GET = route(async (request) => {
  const context = await agentContext(request)
  return json(await teamReport(reportScope(request, context)))
})
