import type { Metadata } from "next"
import { eq } from "drizzle-orm"

import { TeamsSettings } from "@/components/desk/settings/people-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"
import { loadMembers } from "@/lib/server/services/context"
import { avatarUrl } from "@/lib/server/services/serialize"

export const metadata: Metadata = { title: "Teams" }

export default async function TeamsPage() {
  const session = await requireAdmin()
  const [teams, links, members] = await Promise.all([
    db.select().from(schema.teams).where(eq(schema.teams.workspaceId, session.workspace.id)).orderBy(schema.teams.name),
    db
      .select({ teamId: schema.teamMembers.teamId, userId: schema.teamMembers.userId })
      .from(schema.teamMembers)
      .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
      .where(eq(schema.teams.workspaceId, session.workspace.id)),
    loadMembers(session.workspace.id),
  ])
  return (
    <TeamsSettings
      teams={teams.map((team) => ({
        id: team.id,
        name: team.name,
        description: team.description,
        autoAssign: team.autoAssign,
        memberIds: links.filter((link) => link.teamId === team.id).map((link) => link.userId),
      }))}
      agents={members.map((member) => ({ id: member.id, name: member.name, avatarUrl: avatarUrl(member.avatarFileId) }))}
    />
  )
}
