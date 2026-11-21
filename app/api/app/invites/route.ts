import { z } from "zod"

import { ROLES } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { createInvite } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session, me } = await agentContext(request, { admin: true })
  const input = await readJson(request, z.object({ email: z.email("Enter a valid email.").max(200), role: z.enum(ROLES).default("agent") }))
  return json(await createInvite(session.workspace, me, input), { status: 201 })
})
