import type { Metadata } from "next"
import { eq, sql } from "drizzle-orm"

import { InboxList } from "@/components/desk/settings/inbox-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"

export const metadata: Metadata = { title: "Inboxes" }

function detailFor(channel: string, config: Record<string, unknown>) {
  if (channel === "email") return String(config.emailAddress ?? "")
  if (channel === "whatsapp") return String(config.displayPhoneNumber ?? "")
  if (channel === "messenger") return String(config.pageName ?? "")
  if (channel === "instagram") return config.username ? `@${config.username}` : ""
  return ""
}

export default async function InboxesPage() {
  const session = await requireAdmin()
  const rows = await db
    .select({
      inbox: schema.inboxes,
      memberCount: sql<number>`(select count(*)::int from inbox_members im where im.inbox_id = "inboxes"."id")`,
      openCount: sql<number>`(select count(*)::int from conversations c where c.inbox_id = "inboxes"."id" and c.status <> 'resolved')`,
    })
    .from(schema.inboxes)
    .where(eq(schema.inboxes.workspaceId, session.workspace.id))
    .orderBy(schema.inboxes.createdAt)
  return (
    <InboxList
      inboxes={rows.map(({ inbox, memberCount, openCount }) => ({
        id: inbox.id,
        name: inbox.name,
        channel: inbox.channel,
        enabled: inbox.enabled,
        memberCount,
        openCount,
        lastError: inbox.lastError,
        detail: detailFor(inbox.channel, inbox.config),
      }))}
    />
  )
}
