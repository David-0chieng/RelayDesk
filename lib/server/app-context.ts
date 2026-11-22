import "server-only"

import { and, eq, isNull } from "drizzle-orm"

import type { BootstrapDTO } from "@/lib/shared/dto"

import { authenticate, forbidden } from "./api"
import type { SessionContext } from "./auth/session"
import { db, schema } from "./db"
import { systemMailConfigured } from "./mail"
import { latestEventId } from "./realtime/publish"
import { inboxMemberIds, loadMembers, visibleInboxIds, type MemberRow } from "./services/context"
import type { Actor } from "./services/conversations"
import { listFolders } from "./services/folders"
import { listMacros } from "./services/macros"
import { folderCounts } from "./services/queries"
import { agentDTO, avatarUrl } from "./services/serialize"

export interface AgentContext {
  session: SessionContext
  visible: string[]
  members: MemberRow[]
  me: MemberRow
  actor: Actor
}

/** Signed-in agent plus what they may see; the starting point for every dashboard API route. */
export async function agentContext(request: Request, options: { admin?: boolean } = {}): Promise<AgentContext> {
  return contextFor(await authenticate(request, options))
}

/** The same context for Server Components, which get the session from the DAL. */
export async function contextFor(session: SessionContext): Promise<AgentContext> {
  const [visible, members] = await Promise.all([visibleInboxIds(session), loadMembers(session.workspace.id)])
  const me = members.find((member) => member.id === session.user.id)
  if (!me) throw forbidden("You're no longer a member of this workspace.")
  return { session, visible, members, me, actor: { kind: "user", member: me } }
}

export async function bootstrap(context: AgentContext): Promise<BootstrapDTO> {
  const { session, members, me, visible } = context
  const workspaceId = session.workspace.id
  const [teams, teamMembers, inboxes, labels, canned, counts, unread, lastEventId, [anyConversation], macros, folders, slaPolicies] = await Promise.all([
    db.select().from(schema.teams).where(eq(schema.teams.workspaceId, workspaceId)).orderBy(schema.teams.name),
    db
      .select({ teamId: schema.teamMembers.teamId, userId: schema.teamMembers.userId })
      .from(schema.teamMembers)
      .innerJoin(schema.teams, eq(schema.teams.id, schema.teamMembers.teamId))
      .where(eq(schema.teams.workspaceId, workspaceId)),
    db.select().from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspaceId)).orderBy(schema.inboxes.createdAt),
    db.select().from(schema.labels).where(eq(schema.labels.workspaceId, workspaceId)).orderBy(schema.labels.name),
    db.select().from(schema.cannedResponses).where(eq(schema.cannedResponses.workspaceId, workspaceId)).orderBy(schema.cannedResponses.shortCode),
    folderCounts(session, visible),
    db.$count(
      schema.notifications,
      and(eq(schema.notifications.userId, me.id), eq(schema.notifications.workspaceId, workspaceId), isNull(schema.notifications.readAt))
    ),
    latestEventId(workspaceId),
    db.select({ id: schema.conversations.id }).from(schema.conversations).where(eq(schema.conversations.workspaceId, workspaceId)).limit(1),
    listMacros(workspaceId, me.id),
    listFolders(workspaceId, me.id),
    db.select({ id: schema.slaPolicies.id, name: schema.slaPolicies.name }).from(schema.slaPolicies).where(eq(schema.slaPolicies.workspaceId, workspaceId)).orderBy(schema.slaPolicies.name),
  ])
  const memberIdsByInbox = await inboxMemberIds(inboxes.map((inbox) => inbox.id))
  const now = Date.now()
  return {
    me: { ...agentDTO(me, now), phone: me.phone, notificationPrefs: me.notificationPrefs },
    workspace: session.workspace,
    agents: members.map((member) => agentDTO(member, now)),
    teams: teams.map((team) => ({
      id: team.id,
      name: team.name,
      description: team.description,
      autoAssign: team.autoAssign,
      memberIds: teamMembers.filter((row) => row.teamId === team.id).map((row) => row.userId),
    })),
    inboxes: inboxes
      .filter((inbox) => session.role === "admin" || visible.includes(inbox.id))
      .map((inbox) => ({
        id: inbox.id,
        name: inbox.name,
        channel: inbox.channel,
        enabled: inbox.enabled,
        autoAssign: inbox.autoAssign,
        teamId: inbox.teamId,
        memberIds: memberIdsByInbox.get(inbox.id) ?? [],
        lastError: inbox.lastError,
        lastErrorAt: inbox.lastErrorAt?.toISOString() ?? null,
        widgetToken: inbox.channel === "widget" ? inbox.publicToken : null,
      })),
    labels: labels.map((label) => ({ id: label.id, name: label.name, color: label.color, description: label.description })),
    cannedResponses: canned.map((row) => ({ id: row.id, shortCode: row.shortCode, content: row.content, pinned: row.pinned })),
    counts,
    unreadNotifications: unread,
    lastEventId,
    systemMail: systemMailConfigured(),
    hasConversations: Boolean(anyConversation),
    macros,
    folders,
    slaPolicies,
  }
}

export { avatarUrl }
