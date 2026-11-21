import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { renderArticle } from "@/lib/server/services/help-center"

/** The article as readers will see it, rendered by the same code as the help center. */
export const POST = route(async (request) => {
  await agentContext(request, { admin: true })
  const { body } = await readJson(request, z.object({ body: z.string().max(200_000) }))
  return json(renderArticle(body))
})
