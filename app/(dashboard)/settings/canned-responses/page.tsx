import type { Metadata } from "next"
import { eq } from "drizzle-orm"

import { CannedSettings } from "@/components/desk/settings/people-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"

export const metadata: Metadata = { title: "Saved replies" }

export default async function CannedPage() {
  const session = await requireAdmin()
  const rows = await db
    .select()
    .from(schema.cannedResponses)
    .where(eq(schema.cannedResponses.workspaceId, session.workspace.id))
    .orderBy(schema.cannedResponses.shortCode)
  return <CannedSettings items={rows.map((row) => ({ id: row.id, shortCode: row.shortCode, content: row.content, pinned: row.pinned }))} />
}
