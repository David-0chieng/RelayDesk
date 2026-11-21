import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { updateWidgetIdentity } from "@/lib/server/services/inboxes"

/** Admins turn identity verification on or off, require it, or regenerate the signing key. */
export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const input = await readJson(request, z.object({ enabled: z.boolean().optional(), required: z.boolean().optional(), regenerateKey: z.boolean().optional() }).strict())
  return json(await updateWidgetIdentity(session.workspace.id, (await params).id, input))
})
