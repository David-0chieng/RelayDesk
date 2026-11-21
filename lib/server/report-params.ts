import "server-only"

import { z } from "zod"

import { badRequest, parse } from "./api"
import type { AgentContext } from "./app-context"
import { rangeForDays, zonedMidnight, type ReportScope } from "./services/analytics"

const params = z.object({
  days: z.coerce.number().int().min(1).max(366).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  inbox: z.uuid().optional(),
  team: z.uuid().optional(),
  agent: z.uuid().optional(),
  bh: z.enum(["0", "1"]).optional(),
})

/** Date range and filters from the query string, in the workspace's time zone. */
export function reportScope(request: Request, context: AgentContext): ReportScope {
  const input = parse(params, Object.fromEntries(new URL(request.url).searchParams))
  const timezone = context.session.workspace.timezone
  let range: { from: Date; to: Date }
  if (input.from && input.to) {
    const from = zonedMidnight(new Date(`${input.from}T00:00:00Z`), timezone)
    const end = new Date(`${input.to}T00:00:00Z`)
    end.setUTCDate(end.getUTCDate() + 1)
    const to = zonedMidnight(end, timezone)
    if (to <= from) throw badRequest("The end date has to be after the start date.")
    if (to.getTime() - from.getTime() > 366 * 86_400_000) throw badRequest("Pick a range of a year or less.")
    range = { from, to: new Date(Math.min(to.getTime(), Date.now())) }
  } else {
    range = rangeForDays(input.days ?? 7, timezone)
  }
  return {
    workspaceId: context.session.workspace.id,
    visible: context.session.role === "admin" ? null : context.visible,
    timezone,
    ...range,
    inboxId: input.inbox,
    teamId: input.team,
    agentId: input.agent,
    businessHours: input.bh === "1",
  }
}
