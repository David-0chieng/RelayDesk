import { z } from "zod"

import { ROLES } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { createInvite } from "@/lib/server/services/admin"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"

export const POST = route(async (request) => {
  const { session, me } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.invites)
  const input = await readJson(request, z.object({ email: z.email("Enter a valid email.").max(200), role: z.enum(ROLES).default("agent") }))
  return json(await createInvite(session.workspace, me, input), { status: 201 })
})
