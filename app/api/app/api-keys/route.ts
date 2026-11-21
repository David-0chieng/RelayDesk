import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { createApiKey } from "@/lib/server/services/admin"

export const POST = route(async (request) => {
  const { session, me } = await agentContext(request, { admin: true })
  const { name } = await readJson(request, z.object({ name: z.string().trim().min(1, "Name the key.").max(60) }))
  return json(await createApiKey(session.workspace.id, me.id, name), { status: 201 })
})
