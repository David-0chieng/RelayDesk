import type { Metadata } from "next"
import { eq } from "drizzle-orm"

import { MacroSettings } from "@/components/desk/settings/macro-settings"
import { requireAgent } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"
import { listSlaPolicies } from "@/lib/server/services/admin"
import { loadMembers } from "@/lib/server/services/context"
import { listMacros } from "@/lib/server/services/macros"

export const metadata: Metadata = { title: "Macros" }

/** Everyone manages their own macros here; admins also manage the shared ones. */
export default async function MacrosPage() {
  const session = await requireAgent()
  const workspaceId = session.workspace.id
  const [macros, members, teams, labels, inboxes, policies] = await Promise.all([
    listMacros(workspaceId, session.user.id),
    loadMembers(workspaceId),
    db.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams).where(eq(schema.teams.workspaceId, workspaceId)).orderBy(schema.teams.name),
    db.select({ id: schema.labels.id, name: schema.labels.name }).from(schema.labels).where(eq(schema.labels.workspaceId, workspaceId)).orderBy(schema.labels.name),
    db.select({ id: schema.inboxes.id, name: schema.inboxes.name }).from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspaceId)).orderBy(schema.inboxes.createdAt),
    listSlaPolicies(workspaceId),
  ])
  return (
    <MacroSettings
      macros={macros}
      meId={session.user.id}
      isAdmin={session.role === "admin"}
      lookups={{
        agents: members.map((member) => ({ id: member.id, name: member.name })),
        teams,
        labels,
        inboxes,
        slaPolicies: policies.map((policy) => ({ id: policy.id, name: policy.name })),
      }}
    />
  )
}
