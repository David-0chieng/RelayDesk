import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { clientIp, rateLimit } from "@/lib/server/rate-limit"
import { recordArticleEvent } from "@/lib/server/services/help-center"

/** Readers' views and "Was this helpful?" votes. Counted once per visitor per article for a while. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false }, { status: 404 })
  const { event } = await readJson(request, z.object({ event: z.enum(["view", "helpful", "not_helpful"]) }))
  const kind = event === "view" ? "view" : "vote"
  const window = kind === "view" ? 30 * 60 : 24 * 3600
  const limit = await rateLimit(`kb:${kind}:${id}:${clientIp(request.headers)}`, 1, window)
  if (limit.allowed) await recordArticleEvent(id, event)
  return json({ ok: true })
})
