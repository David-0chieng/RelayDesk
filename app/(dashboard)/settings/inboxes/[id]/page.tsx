import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { eq } from "drizzle-orm"

import { InboxDetail } from "@/components/desk/settings/inbox-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"
import { loadMembers } from "@/lib/server/services/context"
import { getInbox, inboxAdminView } from "@/lib/server/services/inboxes"
import { avatarUrl } from "@/lib/server/services/serialize"

export const metadata: Metadata = { title: "Inbox settings" }

export default async function InboxPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const session = await requireAdmin()
  const { id } = await params
  const inbox = await getInbox(session.workspace.id, id)
  if (!inbox) notFound()
  const [view, members, teams] = await Promise.all([
    inboxAdminView(inbox),
    loadMembers(session.workspace.id),
    db.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams).where(eq(schema.teams.workspaceId, session.workspace.id)).orderBy(schema.teams.name),
  ])
  return (
    <InboxDetail
      key={inbox.id}
      inbox={view}
      agents={members.map((member) => ({ id: member.id, name: member.name, avatarUrl: avatarUrl(member.avatarFileId), role: member.role }))}
      teams={teams}
      justCreated={(await searchParams).created === "1"}
    />
  )
}
