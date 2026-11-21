import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { runMacro } from "@/lib/server/services/macros"

/** Runs a macro on one conversation, or on several from the list's bulk actions. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const context = await agentContext(request)
  const { conversationIds } = await readJson(request, z.object({ conversationIds: z.array(z.string().max(40)).min(1).max(25) }))
  return json({ results: await runMacro(context, (await params).id, conversationIds) })
})
