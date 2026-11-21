import { z } from "zod"

import { json, parse, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { listApiRequests } from "@/lib/server/services/developer"

const params = z.object({
  errors: z.enum(["0", "1"]).optional(),
  key: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
})

/** Recent public API requests, for the request log in Settings → API & webhooks. */
export const GET = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const input = parse(params, Object.fromEntries(new URL(request.url).searchParams))
  return json(await listApiRequests(session.workspace.id, { errorsOnly: input.errors === "1", keyId: input.key, limit: input.limit }))
})
