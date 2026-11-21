import { z } from "zod"

import { PRIORITIES } from "@/lib/shared/types"
import { json, parse, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { statusCounts } from "@/lib/server/services/queries"

const filters = z.object({
  view: z.enum(["mine", "unassigned", "all", "mentions"]).default("all"),
  inbox: z.uuid().optional(),
  team: z.uuid().optional(),
  label: z.uuid().optional(),
  q: z.string().max(200).optional(),
  unread: z.enum(["true", "false"]).optional(),
  priority: z.enum(PRIORITIES).optional(),
})

/** Counts for the Open / Pending / Snoozed / Resolved tabs above a conversation list. */
export const GET = route(async (request) => {
  const { session, visible } = await agentContext(request)
  const params = parse(filters, Object.fromEntries(new URL(request.url).searchParams))
  return json(await statusCounts(session, visible, {
      view: params.view,
      inboxId: params.inbox,
      teamId: params.team,
      labelId: params.label,
      q: params.q,
      unread: params.unread === "true",
      priority: params.priority,
    }))
})
