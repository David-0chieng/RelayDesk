import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { listNotifications, markNotificationsRead } from "@/lib/server/services/notifications"

export const GET = route(async (request) => {
  const { session, members } = await agentContext(request)
  return json(await listNotifications(session.workspace.id, session.user.id, members))
})

/** Marks some (or all) notifications as read. */
export const POST = route(async (request) => {
  const { session } = await agentContext(request)
  const input = await readJson(request, z.object({ ids: z.union([z.array(z.uuid()).max(200), z.literal("all")]) }))
  await markNotificationsRead(session.user.id, input.ids, session.workspace.id)
  return json({ ok: true })
})
