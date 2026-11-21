import { z } from "zod"

import { ROLES } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { removeMember, setMemberRole } from "@/lib/server/services/admin"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session, me } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.members)
  const { role } = await readJson(request, z.object({ role: z.enum(ROLES) }))
  await setMemberRole(session.workspace.id, me.id, (await params).id, role)
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session, me } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.members)
  await removeMember(session.workspace.id, me.id, (await params).id)
  return json({ ok: true })
})
