import { z } from "zod"

import { CHANNELS } from "@/lib/shared/types"
import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { createChannelInbox } from "@/lib/server/services/inboxes"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"

/** Connects a new channel. Credentials are checked with the provider before anything is saved. */
export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const input = await readJson(
    request,
    z.object({
      name: z.string().trim().min(1, "Give the inbox a name.").max(80),
      channel: z.enum(CHANNELS),
      form: z.record(z.string(), z.unknown()).default({}),
      memberIds: z.array(z.uuid()).max(500).optional(),
    })
  )
  if (input.channel !== "widget") blockInDemo(session.workspace, DEMO_LIMITS.channels)
  const inbox = await createChannelInbox(session.workspace.id, input)
  return json({ id: inbox.id }, { status: 201 })
})
