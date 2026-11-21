import { z } from "zod"

import { json, parse, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { reportScope } from "@/lib/server/report-params"
import { csatReport } from "@/lib/server/services/analytics"

const options = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comments: z.enum(["0", "1"]).optional(),
  page: z.coerce.number().int().min(1).max(10_000).optional(),
})

export const GET = route(async (request) => {
  const context = await agentContext(request)
  const scope = reportScope(request, context)
  const input = parse(options, Object.fromEntries(new URL(request.url).searchParams))
  return json(await csatReport(scope, { rating: input.rating, withComments: input.comments === "1", page: input.page }))
})
