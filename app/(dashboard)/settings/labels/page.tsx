import type { Metadata } from "next"
import { eq, sql } from "drizzle-orm"

import { LabelsSettings } from "@/components/desk/settings/people-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"

export const metadata: Metadata = { title: "Labels" }

export default async function LabelsPage() {
  const session = await requireAdmin()
  const rows = await db
    .select({
      label: schema.labels,
      count: sql<number>`(select count(*)::int from conversation_labels cl join conversations c on c.id = cl.conversation_id where cl.label_id = "labels"."id" and c.status <> 'resolved')`,
    })
    .from(schema.labels)
    .where(eq(schema.labels.workspaceId, session.workspace.id))
    .orderBy(schema.labels.name)
  return <LabelsSettings labels={rows.map(({ label, count }) => ({ id: label.id, name: label.name, color: label.color, description: label.description, count }))} />
}
