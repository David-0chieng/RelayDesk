import type { Metadata } from "next"

import { WorkspaceGeneral } from "@/components/desk/settings/workspace-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { listSlaPolicies } from "@/lib/server/services/admin"

export const metadata: Metadata = { title: "Workspace settings" }

export default async function WorkspacePage() {
  const session = await requireAdmin()
  const policies = await listSlaPolicies(session.workspace.id)
  return (
    <WorkspaceGeneral
      name={session.workspace.name}
      timezone={session.workspace.timezone}
      settings={session.workspace.settings}
      slaPolicies={policies.map((policy) => ({ id: policy.id, name: policy.name }))}
    />
  )
}
