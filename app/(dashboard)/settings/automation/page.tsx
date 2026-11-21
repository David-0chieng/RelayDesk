import type { Metadata } from "next"
import { eq } from "drizzle-orm"

import { AutomationSettings } from "@/components/desk/settings/automation-settings"
import type { Action, AutomationEvent, Condition } from "@/lib/shared/automation"
import { requireAdmin } from "@/lib/server/auth/dal"
import { db, schema } from "@/lib/server/db"
import { listAutomationRules, listSlaPolicies } from "@/lib/server/services/admin"
import { loadMembers } from "@/lib/server/services/context"

export const metadata: Metadata = { title: "Automation" }

export default async function AutomationPage() {
  const session = await requireAdmin()
  const workspaceId = session.workspace.id
  const [rules, members, teams, labels, inboxes, policies] = await Promise.all([
    listAutomationRules(workspaceId),
    loadMembers(workspaceId),
    db.select({ id: schema.teams.id, name: schema.teams.name }).from(schema.teams).where(eq(schema.teams.workspaceId, workspaceId)).orderBy(schema.teams.name),
    db.select({ id: schema.labels.id, name: schema.labels.name }).from(schema.labels).where(eq(schema.labels.workspaceId, workspaceId)).orderBy(schema.labels.name),
    db.select({ id: schema.inboxes.id, name: schema.inboxes.name }).from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspaceId)).orderBy(schema.inboxes.createdAt),
    listSlaPolicies(workspaceId),
  ])
  return (
    <AutomationSettings
      rules={rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        description: rule.description,
        event: rule.event as AutomationEvent,
        conditions: rule.conditions as Condition[],
        actions: rule.actions as Action[],
        enabled: rule.enabled,
        runCount: rule.runCount,
        lastRunAt: rule.lastRunAt?.toISOString() ?? null,
      }))}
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
