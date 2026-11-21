import { json, notFound, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { issuePasswordReset } from "@/lib/server/auth/accounts"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"

/** An admin makes a one-hour password reset link to hand to a teammate who's locked out. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, members } = await agentContext(request, { admin: true })
  blockInDemo(session.workspace, DEMO_LIMITS.resetLinks)
  const { id } = await params
  const member = members.find((item) => item.id === id)
  if (!member) throw notFound("That person")
  return json({ link: await issuePasswordReset(member.id) })
})
