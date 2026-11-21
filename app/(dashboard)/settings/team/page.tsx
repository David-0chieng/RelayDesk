import type { Metadata } from "next"

import { TeamMembers } from "@/components/desk/settings/people-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { systemMailConfigured } from "@/lib/server/mail"
import { listMembers } from "@/lib/server/services/admin"

export const metadata: Metadata = { title: "Team members" }

export default async function TeamPage() {
  const session = await requireAdmin()
  const { members, invites } = await listMembers(session.workspace.id)
  return <TeamMembers meId={session.user.id} members={members} invites={invites} systemMail={systemMailConfigured()} />
}
