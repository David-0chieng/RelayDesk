import "server-only"

import { and, asc, desc, eq, gt, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm"

import type { ConversationDTO, ConversationListItemDTO, FolderCounts, MessageDTO, Page } from "@/lib/shared/dto"
import type { ConversationStatus, Priority } from "@/lib/shared/types"

import type { SessionContext } from "../auth/session"
import { badRequest, forbidden, notFound } from "../api"
import { db, schema } from "../db"
import { loadMembers } from "./context"
import { labelIdsFor } from "./conversations"
import { conversationDTO, conversationListItemDTO, messageDTO } from "./serialize"

const c = schema.conversations

export type ConversationView = "mine" | "unassigned" | "all" | "mentions"
export type ConversationSort = "newest" | "oldest" | "waiting" | "priority"

export interface ListFilters {
  view: ConversationView
  status: ConversationStatus | "all"
  inboxId?: string | null
  teamId?: string | null
  labelId?: string | null
  q?: string | null
  unread?: boolean
  priority?: Priority | null
  sort: ConversationSort
  page: number
  pageSize: number
}

type Viewer = Pick<SessionContext, "user" | "workspace" | "role">

function baseConditions(viewer: Viewer, visible: string[]): SQL[] {
  const conditions: SQL[] = [eq(c.workspaceId, viewer.workspace.id)]
  if (viewer.role !== "admin") conditions.push(visible.length ? inArray(c.inboxId, visible) : sql`false`)
  return conditions
}

function viewCondition(view: ConversationView, userId: string): SQL | null {
  if (view === "mine") return eq(c.assigneeId, userId)
  if (view === "unassigned") return isNull(c.assigneeId)
  if (view === "mentions") {
    return sql`exists (select 1 from mentions m where m.conversation_id = "conversations"."id" and m.user_id = ${userId})`
  }
  return null
}

function searchCondition(raw: string): SQL | null {
  const q = raw.trim().slice(0, 200)
  if (!q) return null
  const like = `%${q.replace(/[%_\\]/g, (character) => `\\${character}`)}%`
  const parts: SQL[] = [
    ilike(c.subject, like),
    sql`exists (select 1 from contacts ct where ct.id = "conversations"."contact_id" and (ct.name ilike ${like} or ct.email ilike ${like} or ct.phone ilike ${like}))`,
    sql`exists (select 1 from messages m where m.conversation_id = "conversations"."id" and m.type in ('incoming','outgoing','note') and m.body ilike ${like})`,
  ]
  const number = q.match(/^#?(\d{1,9})$/)
  if (number) parts.push(eq(c.number, Number(number[1])))
  return or(...parts)!
}

type FolderFilters = Pick<ListFilters, "view" | "inboxId" | "teamId" | "labelId" | "q" | "unread" | "priority">

/** Everything that narrows a list except the status, shared by the list and its tab counts. */
function folderConditions(viewer: Viewer, visible: string[], filters: FolderFilters): SQL[] {
  const conditions = baseConditions(viewer, visible)
  const view = viewCondition(filters.view, viewer.user.id)
  if (view) conditions.push(view)
  if (filters.inboxId) conditions.push(eq(c.inboxId, filters.inboxId))
  if (filters.teamId) conditions.push(eq(c.teamId, filters.teamId))
  if (filters.labelId) {
    conditions.push(sql`exists (select 1 from conversation_labels cl where cl.conversation_id = "conversations"."id" and cl.label_id = ${filters.labelId})`)
  }
  if (filters.q) {
    const search = searchCondition(filters.q)
    if (search) conditions.push(search)
  }
  if (filters.unread) conditions.push(gt(c.unreadCount, 0))
  if (filters.priority) conditions.push(eq(c.priority, filters.priority))
  return conditions
}

/** How many conversations each status tab of a list holds. */
export async function statusCounts(viewer: Viewer, visible: string[], filters: FolderFilters) {
  const [row] = await db
    .select({
      open: sql<number>`count(*) filter (where ${c.status} = 'open')::int`,
      pending: sql<number>`count(*) filter (where ${c.status} = 'pending')::int`,
      snoozed: sql<number>`count(*) filter (where ${c.status} = 'snoozed')::int`,
      resolved: sql<number>`count(*) filter (where ${c.status} = 'resolved')::int`,
    })
    .from(c)
    .where(and(...folderConditions(viewer, visible, filters)))
  return { ...row, all: row.open + row.pending + row.snoozed + row.resolved }
}

export async function listConversations(viewer: Viewer, visible: string[], filters: ListFilters): Promise<Page<ConversationListItemDTO>> {
  const conditions = folderConditions(viewer, visible, filters)
  if (filters.status !== "all") conditions.push(eq(c.status, filters.status))
  const where = and(...conditions)

  const order =
    filters.sort === "oldest"
      ? [asc(c.lastMessageAt)]
      : filters.sort === "waiting"
        ? [sql`${c.waitingSince} asc nulls last`, desc(c.lastMessageAt)]
        : filters.sort === "priority"
          ? [
              sql`case ${c.priority} when 'urgent' then 4 when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end desc`,
              desc(c.lastMessageAt),
            ]
          : [desc(c.lastMessageAt)]

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        conversation: c,
        channel: schema.inboxes.channel,
        contact: {
          id: schema.contacts.id,
          name: schema.contacts.name,
          email: schema.contacts.email,
          phone: schema.contacts.phone,
          avatarUrl: schema.contacts.avatarUrl,
        },
      })
      .from(c)
      .innerJoin(schema.contacts, eq(schema.contacts.id, c.contactId))
      .innerJoin(schema.inboxes, eq(schema.inboxes.id, c.inboxId))
      .where(where)
      .orderBy(...order)
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db.select({ total: sql<number>`count(*)::int` }).from(c).where(where),
  ])
  const labels = await labelIdsFor(db, rows.map((row) => row.conversation.id))
  return {
    items: rows.map((row) => conversationListItemDTO(row.conversation, row.contact, row.channel, labels.get(row.conversation.id) ?? [])),
    total,
    page: filters.page,
    pageSize: filters.pageSize,
  }
}

/** Loads a conversation the viewer is allowed to see, by id or by #number. */
export async function findVisibleConversation(viewer: Viewer, visible: string[], idOrNumber: string) {
  const byNumber = /^\d{1,9}$/.test(idOrNumber)
  if (!byNumber && !/^[0-9a-f-]{36}$/i.test(idOrNumber)) throw notFound("That conversation")
  const [row] = await db
    .select({ conversation: c, contact: schema.contacts, inbox: schema.inboxes, identity: schema.contactIdentities })
    .from(c)
    .innerJoin(schema.contacts, eq(schema.contacts.id, c.contactId))
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, c.inboxId))
    .leftJoin(schema.contactIdentities, eq(schema.contactIdentities.id, c.contactIdentityId))
    .where(and(eq(c.workspaceId, viewer.workspace.id), byNumber ? eq(c.number, Number(idOrNumber)) : eq(c.id, idOrNumber)))
    .limit(1)
  if (!row) throw notFound("That conversation")
  if (viewer.role !== "admin" && !visible.includes(row.conversation.inboxId)) throw forbidden("You don't have access to this inbox.")
  return row
}

export async function getConversation(viewer: Viewer, visible: string[], idOrNumber: string): Promise<ConversationDTO> {
  const row = await findVisibleConversation(viewer, visible, idOrNumber)
  const labels = await labelIdsFor(db, [row.conversation.id])
  const [csat] = await db
    .select({ rating: schema.csatResponses.rating, comment: schema.csatResponses.comment, createdAt: schema.csatResponses.createdAt })
    .from(schema.csatResponses)
    .where(eq(schema.csatResponses.conversationId, row.conversation.id))
    .limit(1)
  return conversationDTO(row.conversation, row.contact, row.inbox.channel, labels.get(row.conversation.id) ?? [], {
    sourceId: row.identity?.sourceId ?? null,
    inboxConfig: row.inbox.config,
    csat: csat ?? null,
  })
}

/** Newest messages first from the database, returned oldest-first for display. */
export async function listMessages(
  viewer: Viewer,
  visible: string[],
  conversationId: string,
  options: { before?: string | null; limit?: number } = {}
): Promise<{ items: MessageDTO[]; hasMore: boolean }> {
  const row = await findVisibleConversation(viewer, visible, conversationId)
  const limit = Math.min(Math.max(options.limit ?? 60, 1), 200)
  const conditions: SQL[] = [eq(schema.messages.conversationId, row.conversation.id)]
  if (options.before) {
    const [pivot] = await db
      .select({ id: schema.messages.id, createdAt: schema.messages.createdAt })
      .from(schema.messages)
      .where(and(eq(schema.messages.id, options.before), eq(schema.messages.conversationId, row.conversation.id)))
    if (!pivot) throw badRequest("`before` isn't a message in this conversation.", { before: "Unknown message." })
    // Same order as the listing, so messages sharing a timestamp are neither repeated nor skipped.
    conditions.push(sql`(${schema.messages.createdAt}, ${schema.messages.id}) < (${pivot.createdAt.toISOString()}::timestamptz, ${pivot.id}::uuid)`)
  }
  const rows = await db
    .select()
    .from(schema.messages)
    .where(and(...conditions))
    .orderBy(desc(schema.messages.createdAt), desc(schema.messages.id))
    .limit(limit + 1)
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit).reverse()
  const files = page.length
    ? await db.select().from(schema.files).where(inArray(schema.files.messageId, page.map((message) => message.id)))
    : []
  const filesBy = new Map<string, typeof files>()
  for (const file of files) filesBy.set(file.messageId!, [...(filesBy.get(file.messageId!) ?? []), file])
  const members = await loadMembers(viewer.workspace.id)
  const agents = new Map(members.map((member) => [member.id, member]))
  return {
    items: page.map((message) => messageDTO(message, filesBy.get(message.id) ?? [], { agents, contact: row.contact })),
    hasMore,
  }
}

export async function folderCounts(viewer: Viewer, visible: string[]): Promise<FolderCounts> {
  const conditions = baseConditions(viewer, visible)
  const me = viewer.user.id
  const [totals] = await db
    .select({
      mine: sql<number>`count(*) filter (where ${c.status} = 'open' and ${c.assigneeId} = ${me})::int`,
      unassigned: sql<number>`count(*) filter (where ${c.status} = 'open' and ${c.assigneeId} is null)::int`,
      all: sql<number>`count(*) filter (where ${c.status} = 'open')::int`,
      mentions: sql<number>`count(*) filter (where ${c.status} = 'open' and exists (select 1 from mentions m where m.conversation_id = "conversations"."id" and m.user_id = ${me}))::int`,
      snoozed: sql<number>`count(*) filter (where ${c.status} = 'snoozed')::int`,
    })
    .from(c)
    .where(and(...conditions))

  const open = and(...conditions, eq(c.status, "open"))
  const [byInbox, byTeam, byLabel] = await Promise.all([
    db.select({ key: c.inboxId, count: sql<number>`count(*)::int` }).from(c).where(open).groupBy(c.inboxId),
    db.select({ key: c.teamId, count: sql<number>`count(*)::int` }).from(c).where(open).groupBy(c.teamId),
    db
      .select({ key: schema.conversationLabels.labelId, count: sql<number>`count(*)::int` })
      .from(c)
      .innerJoin(schema.conversationLabels, eq(schema.conversationLabels.conversationId, c.id))
      .where(open)
      .groupBy(schema.conversationLabels.labelId),
  ])
  const toRecord = (rows: { key: string | null; count: number }[]) =>
    Object.fromEntries(rows.filter((row) => row.key).map((row) => [row.key as string, row.count]))
  return { ...totals, byInbox: toRecord(byInbox), byTeam: toRecord(byTeam), byLabel: toRecord(byLabel) }
}
