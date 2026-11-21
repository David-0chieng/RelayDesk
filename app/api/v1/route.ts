import { eq } from "drizzle-orm"

import { apiRoute, json } from "@/lib/server/api-v1"
import { db, schema } from "@/lib/server/db"

/** The workspace behind this key, with the ids other endpoints take (inboxes, teammates, teams, labels). */
export const GET = apiRoute(async (_request, api) => {
  const workspaceId = api.viewer.workspace.id
  const [inboxes, teams, labels] = await Promise.all([
    db.select().from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspaceId)).orderBy(schema.inboxes.createdAt),
    db.select().from(schema.teams).where(eq(schema.teams.workspaceId, workspaceId)).orderBy(schema.teams.name),
    db.select().from(schema.labels).where(eq(schema.labels.workspaceId, workspaceId)).orderBy(schema.labels.name),
  ])
  return json({
    workspace: { id: workspaceId, name: api.viewer.workspace.name, timezone: api.viewer.workspace.timezone },
    apiKey: { id: api.key.id, name: api.key.name, permissions: api.key.permissions, expiresAt: api.key.expiresAt?.toISOString() ?? null },
    inboxes: inboxes.map((inbox) => ({ id: inbox.id, name: inbox.name, channel: inbox.channel, enabled: inbox.enabled })),
    teammates: api.members.map((member) => ({ id: member.id, name: member.name, email: member.email, role: member.role, availability: member.availability })),
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
    labels: labels.map((label) => ({ id: label.id, name: label.name, color: label.color })),
  })
})
