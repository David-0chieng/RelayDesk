import { z } from "zod"

import { badRequest, json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { changePassword } from "@/lib/server/auth/accounts"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"
import { rateLimit } from "@/lib/server/rate-limit"

export const POST = route(async (request) => {
  const { session, me } = await agentContext(request)
  blockInDemo(session.workspace, DEMO_LIMITS.password)
  const input = await readJson(
    request,
    z.object({
      currentPassword: z.string().min(1, "Enter your current password.").max(200),
      newPassword: z.string().min(8, "Use at least 8 characters.").max(256, "That password is too long."),
    })
  )
  if (!(await rateLimit(`password-change:${me.id}`, 10, 900)).allowed) throw badRequest("Too many attempts. Try again in a few minutes.")
  if (!(await changePassword(me.id, input.currentPassword, input.newPassword))) {
    throw badRequest("Your current password isn't right.", { currentPassword: "That isn't your current password." })
  }
  return json({ ok: true })
})
