import "server-only"

import { sql, type SQL } from "drizzle-orm"

import type { Channel } from "@/lib/shared/types"

import { db } from "../db"
import { avatarUrl } from "./serialize"

/** Who and what a report covers. `visible` is null for admins (everything). */
export interface ReportScope {
  workspaceId: string
  visible: string[] | null
  timezone: string
  from: Date
  to: Date
  inboxId?: string | null
  teamId?: string | null
  agentId?: string | null
  businessHours?: boolean
}

const rows = async <T>(query: SQL) => (await db.execute<T & Record<string, unknown>>(query)).rows as T[]
const num = (value: unknown) => (value === null || value === undefined ? null : Number(value))

/** Filters on a conversations row aliased `c`. */
function conversationFilters(scope: ReportScope, options: { agentColumn?: string } = {}) {
  const parts: SQL[] = [sql`c.workspace_id = ${scope.workspaceId}`]
  if (scope.visible) parts.push(scope.visible.length ? sql`c.inbox_id in ${scope.visible}` : sql`false`)
  if (scope.inboxId) parts.push(sql`c.inbox_id = ${scope.inboxId}`)
  if (scope.teamId) parts.push(sql`c.team_id = ${scope.teamId}`)
  if (scope.agentId) parts.push(sql`${sql.raw(options.agentColumn ?? "c.assignee_id")} = ${scope.agentId}`)
  return sql.join(parts, sql` and `)
}

const valueColumn = (scope: ReportScope) => sql.raw(scope.businessHours ? "e.value_business_hours" : "e.value")
const inRange = (column: string, from: Date, to: Date) => sql`${sql.raw(column)} >= ${from.toISOString()}::timestamptz and ${sql.raw(column)} < ${to.toISOString()}::timestamptz`

async function kpis(scope: ReportScope) {
  const value = valueColumn(scope)
  const [row] = await rows<{
    created: number
    first_response: number | null
    resolution: number | null
    resolved: number
    csat_positive: number
    csat_total: number
  }>(sql`
    select
      (select count(*)::int from conversations c where ${conversationFilters(scope)} and ${inRange("c.created_at", scope.from, scope.to)}) as created,
      (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
        where ${conversationFilters(scope, { agentColumn: "e.user_id" })} and e.name = 'first_response' and ${inRange("e.ended_at", scope.from, scope.to)}) as first_response,
      (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
        where ${conversationFilters(scope, { agentColumn: "e.user_id" })} and e.name = 'resolution' and ${inRange("e.ended_at", scope.from, scope.to)}) as resolution,
      (select count(*)::int from report_events e join conversations c on c.id = e.conversation_id
        where ${conversationFilters(scope, { agentColumn: "e.user_id" })} and e.name = 'resolution' and ${inRange("e.ended_at", scope.from, scope.to)}) as resolved,
      (select count(*) filter (where r.rating >= 4)::int from csat_responses r join conversations c on c.id = r.conversation_id
        where ${conversationFilters(scope, { agentColumn: "r.assignee_id" })} and ${inRange("r.created_at", scope.from, scope.to)}) as csat_positive,
      (select count(*)::int from csat_responses r join conversations c on c.id = r.conversation_id
        where ${conversationFilters(scope, { agentColumn: "r.assignee_id" })} and ${inRange("r.created_at", scope.from, scope.to)}) as csat_total
  `)
  return {
    created: row.created,
    firstResponse: num(row.first_response),
    resolution: num(row.resolution),
    resolved: row.resolved,
    csat: row.csat_total ? Math.round((row.csat_positive / row.csat_total) * 1000) / 10 : null,
    csatResponses: row.csat_total,
  }
}

export async function analyticsOverview(scope: ReportScope) {
  const length = scope.to.getTime() - scope.from.getTime()
  const previous = { ...scope, from: new Date(scope.from.getTime() - length), to: scope.from }
  const value = valueColumn(scope)
  const tz = scope.timezone

  const [current, before, [now], days, channels, heat] = await Promise.all([
    kpis(scope),
    kpis(previous),
    rows<{ open: number; waiting: number; unassigned: number }>(sql`
      select count(*) filter (where c.status = 'open')::int as open,
             count(*) filter (where c.status = 'open' and c.waiting_since is not null)::int as waiting,
             count(*) filter (where c.status = 'open' and c.assignee_id is null)::int as unassigned
      from conversations c where ${conversationFilters(scope)}
    `),
    rows<{ day: string; created: number; resolved: number; first_response: number | null }>(sql`
      with days as (
        select generate_series((${scope.from.toISOString()}::timestamptz at time zone ${tz})::date, ((${scope.to.toISOString()}::timestamptz - interval '1 second') at time zone ${tz})::date, interval '1 day')::date as day
      )
      select d.day::text as day,
        (select count(*)::int from conversations c where ${conversationFilters(scope)} and (c.created_at at time zone ${tz})::date = d.day) as created,
        (select count(*)::int from report_events e join conversations c on c.id = e.conversation_id
          where ${conversationFilters(scope, { agentColumn: "e.user_id" })} and e.name = 'resolution' and (e.ended_at at time zone ${tz})::date = d.day) as resolved,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
          where ${conversationFilters(scope, { agentColumn: "e.user_id" })} and e.name = 'first_response' and (e.ended_at at time zone ${tz})::date = d.day) as first_response
      from days d order by d.day
    `),
    rows<{ channel: Channel; count: number }>(sql`
      select i.channel, count(*)::int as count from conversations c join inboxes i on i.id = c.inbox_id
      where ${conversationFilters(scope)} and ${inRange("c.created_at", scope.from, scope.to)}
      group by i.channel order by count desc
    `),
    rows<{ dow: number; hour: number; count: number }>(sql`
      select extract(isodow from c.created_at at time zone ${tz})::int as dow, extract(hour from c.created_at at time zone ${tz})::int as hour, count(*)::int as count
      from conversations c where ${conversationFilters(scope)} and ${inRange("c.created_at", scope.from, scope.to)}
      group by 1, 2
    `),
  ])

  return {
    range: { from: scope.from.toISOString(), to: scope.to.toISOString(), timezone: tz },
    kpis: { current, previous: before },
    now,
    days: days.map((day) => ({ day: day.day, created: day.created, resolved: day.resolved, firstResponse: num(day.first_response) })),
    channels,
    heatmap: heat,
  }
}

export type AnalyticsOverview = Awaited<ReturnType<typeof analyticsOverview>>

export async function teamReport(scope: ReportScope) {
  const value = valueColumn(scope)
  const range = (column: string) => inRange(column, scope.from, scope.to)
  const scoped = conversationFilters({ ...scope, agentId: null })

  const [agents, [team], channels, labels] = await Promise.all([
    rows<{
      id: string
      name: string
      job_title: string
      avatar_file_id: string | null
      handled: number
      resolved: number
      first_reply: number | null
      resolution: number | null
      csat_positive: number
      csat_total: number
      open_now: number
    }>(sql`
      select u.id, u.name, u.job_title, u.avatar_file_id,
        (select count(distinct e.conversation_id)::int from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.user_id = u.id and e.name in ('first_response', 'reply') and ${range("e.ended_at")}) as handled,
        (select count(*)::int from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.user_id = u.id and e.name = 'resolution' and ${range("e.ended_at")}) as resolved,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.user_id = u.id and e.name = 'first_response' and ${range("e.ended_at")}) as first_reply,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.user_id = u.id and e.name = 'resolution' and ${range("e.ended_at")}) as resolution,
        (select count(*) filter (where r.rating >= 4)::int from csat_responses r join conversations c on c.id = r.conversation_id
          where ${scoped} and r.assignee_id = u.id and ${range("r.created_at")}) as csat_positive,
        (select count(*)::int from csat_responses r join conversations c on c.id = r.conversation_id
          where ${scoped} and r.assignee_id = u.id and ${range("r.created_at")}) as csat_total,
        (select count(*)::int from conversations c where ${scoped} and c.assignee_id = u.id and c.status = 'open') as open_now
      from memberships m join users u on u.id = m.user_id
      where m.workspace_id = ${scope.workspaceId}
      order by u.name
    `),
    rows<{ handled: number; resolved: number; first_reply: number | null; resolution: number | null; csat_positive: number; csat_total: number; open_now: number; created: number }>(sql`
      select
        (select count(distinct e.conversation_id)::int from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.name in ('first_response', 'reply') and ${range("e.ended_at")}) as handled,
        (select count(*)::int from report_events e join conversations c on c.id = e.conversation_id where ${scoped} and e.name = 'resolution' and ${range("e.ended_at")}) as resolved,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.name = 'first_response' and ${range("e.ended_at")}) as first_reply,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c on c.id = e.conversation_id
          where ${scoped} and e.name = 'resolution' and ${range("e.ended_at")}) as resolution,
        (select count(*) filter (where r.rating >= 4)::int from csat_responses r join conversations c on c.id = r.conversation_id where ${scoped} and ${range("r.created_at")}) as csat_positive,
        (select count(*)::int from csat_responses r join conversations c on c.id = r.conversation_id where ${scoped} and ${range("r.created_at")}) as csat_total,
        (select count(*)::int from conversations c where ${scoped} and c.status = 'open') as open_now,
        (select count(*)::int from conversations c where ${scoped} and ${range("c.created_at")}) as created
    `),
    rows<{ channel: Channel; created: number; resolved: number; first_reply: number | null; csat_positive: number; csat_total: number }>(sql`
      select i.channel,
        count(distinct c.id) filter (where ${range("c.created_at")})::int as created,
        (select count(*)::int from report_events e join conversations c2 on c2.id = e.conversation_id join inboxes i2 on i2.id = c2.inbox_id
          where e.workspace_id = ${scope.workspaceId} and i2.channel = i.channel and e.name = 'resolution' and ${range("e.ended_at")}
          ${scope.visible ? (scope.visible.length ? sql`and c2.inbox_id in ${scope.visible}` : sql`and false`) : sql``}) as resolved,
        (select percentile_cont(0.5) within group (order by ${value}) from report_events e join conversations c2 on c2.id = e.conversation_id join inboxes i2 on i2.id = c2.inbox_id
          where e.workspace_id = ${scope.workspaceId} and i2.channel = i.channel and e.name = 'first_response' and ${range("e.ended_at")}
          ${scope.visible ? (scope.visible.length ? sql`and c2.inbox_id in ${scope.visible}` : sql`and false`) : sql``}) as first_reply,
        (select count(*) filter (where r.rating >= 4)::int from csat_responses r join inboxes i2 on i2.id = r.inbox_id
          where r.workspace_id = ${scope.workspaceId} and i2.channel = i.channel and ${range("r.created_at")}) as csat_positive,
        (select count(*)::int from csat_responses r join inboxes i2 on i2.id = r.inbox_id
          where r.workspace_id = ${scope.workspaceId} and i2.channel = i.channel and ${range("r.created_at")}) as csat_total
      from conversations c join inboxes i on i.id = c.inbox_id
      where ${scoped}
      group by i.channel
      order by created desc
    `),
    rows<{ id: string; name: string; color: string; count: number }>(sql`
      select l.id, l.name, l.color,
        (select count(*)::int from conversation_labels cl join conversations c on c.id = cl.conversation_id
          where cl.label_id = l.id and ${scoped} and ${range("c.created_at")}) as count
      from labels l where l.workspace_id = ${scope.workspaceId}
      order by count desc, l.name
    `),
  ])

  const csat = (positive: number, total: number) => (total ? Math.round((positive / total) * 1000) / 10 : null)
  return {
    range: { from: scope.from.toISOString(), to: scope.to.toISOString(), timezone: scope.timezone },
    agents: agents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      jobTitle: agent.job_title,
      avatarUrl: avatarUrl(agent.avatar_file_id),
      handled: agent.handled,
      resolved: agent.resolved,
      firstReply: num(agent.first_reply),
      resolution: num(agent.resolution),
      csat: csat(agent.csat_positive, agent.csat_total),
      openNow: agent.open_now,
    })),
    team: {
      created: team.created,
      handled: team.handled,
      resolved: team.resolved,
      firstReply: num(team.first_reply),
      resolution: num(team.resolution),
      csat: csat(team.csat_positive, team.csat_total),
      openNow: team.open_now,
    },
    channels: channels
      .filter((row) => row.created || row.resolved)
      .map((row) => ({ channel: row.channel, created: row.created, resolved: row.resolved, firstReply: num(row.first_reply), csat: csat(row.csat_positive, row.csat_total) })),
    labels: labels.filter((label) => label.count > 0),
  }
}

export type TeamReport = Awaited<ReturnType<typeof teamReport>>

/* ───────────────────────────── Customer satisfaction ───────────────────────────── */

export const CSAT_PAGE_SIZE = 25

export interface CsatListOptions {
  /** Only this rating (1–5). */
  rating?: number | null
  /** Only responses that came with a written comment. */
  withComments?: boolean
}

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : null)

/**
 * Ratings in the period plus how many surveys went out. Response rate counts the surveys sent in the
 * period that have been answered (whenever that happened), so it can't go above 100%.
 */
async function csatSummary(scope: ReportScope) {
  const [[ratings], [surveys]] = await Promise.all([
    rows<{ responses: number; positive: number; average: number | null; r1: number; r2: number; r3: number; r4: number; r5: number }>(sql`
      select count(*)::int as responses,
        count(*) filter (where r.rating >= 4)::int as positive,
        avg(r.rating)::float as average,
        count(*) filter (where r.rating = 1)::int as r1,
        count(*) filter (where r.rating = 2)::int as r2,
        count(*) filter (where r.rating = 3)::int as r3,
        count(*) filter (where r.rating = 4)::int as r4,
        count(*) filter (where r.rating = 5)::int as r5
      from csat_responses r join conversations c on c.id = r.conversation_id
      where ${conversationFilters(scope, { agentColumn: "r.assignee_id" })} and ${inRange("r.created_at", scope.from, scope.to)}
    `),
    rows<{ sent: number; answered: number }>(sql`
      select count(*)::int as sent,
        count(*) filter (where exists (select 1 from csat_responses r where r.conversation_id = c.id))::int as answered
      from conversations c
      where ${conversationFilters(scope)} and ${inRange("c.csat_sent_at", scope.from, scope.to)}
    `),
  ])
  return {
    responses: ratings.responses,
    positive: ratings.positive,
    satisfaction: percent(ratings.positive, ratings.responses),
    average: ratings.average === null ? null : Math.round(Number(ratings.average) * 10) / 10,
    sent: surveys.sent,
    answered: surveys.answered,
    responseRate: percent(surveys.answered, surveys.sent),
    distribution: [1, 2, 3, 4, 5].map((rating) => ({ rating, count: ratings[`r${rating}` as "r1"] })),
  }
}

function csatListWhere(scope: ReportScope, options: CsatListOptions) {
  const parts: SQL[] = [conversationFilters(scope, { agentColumn: "r.assignee_id" }), inRange("r.created_at", scope.from, scope.to)]
  if (options.rating) parts.push(sql`r.rating = ${options.rating}`)
  if (options.withComments) parts.push(sql`btrim(r.comment) <> ''`)
  return sql.join(parts, sql` and `)
}

/** Individual ratings, newest first, with who gave them and who was looking after the conversation. */
export async function csatResponseRows(scope: ReportScope, options: CsatListOptions & { limit: number; offset?: number }) {
  const list = await rows<{
    id: string
    rating: number
    comment: string
    created_at: string
    number: number
    contact_id: string | null
    contact_name: string | null
    contact_email: string | null
    contact_avatar: string | null
    agent_id: string | null
    agent_name: string | null
    agent_avatar: string | null
    inbox_name: string | null
    channel: Channel | null
  }>(sql`
    select r.id, r.rating, r.comment, r.created_at, c.number,
      ct.id as contact_id, ct.name as contact_name, ct.email as contact_email, ct.avatar_url as contact_avatar,
      u.id as agent_id, u.name as agent_name, u.avatar_file_id as agent_avatar,
      i.name as inbox_name, i.channel
    from csat_responses r
    join conversations c on c.id = r.conversation_id
    left join contacts ct on ct.id = coalesce(r.contact_id, c.contact_id)
    left join users u on u.id = r.assignee_id
    left join inboxes i on i.id = c.inbox_id
    where ${csatListWhere(scope, options)}
    order by r.created_at desc, r.id desc
    limit ${options.limit} offset ${options.offset ?? 0}
  `)
  return list.map((row) => ({
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    createdAt: new Date(row.created_at).toISOString(),
    conversationNumber: row.number,
    contact: row.contact_id ? { id: row.contact_id, name: row.contact_name || row.contact_email || "Unknown customer", email: row.contact_email, avatarUrl: row.contact_avatar } : null,
    agent: row.agent_id ? { id: row.agent_id, name: row.agent_name ?? "", avatarUrl: avatarUrl(row.agent_avatar) } : null,
    inbox: row.inbox_name ? { name: row.inbox_name, channel: row.channel! } : null,
  }))
}

export async function csatReport(scope: ReportScope, options: CsatListOptions & { page?: number } = {}) {
  const length = scope.to.getTime() - scope.from.getTime()
  const previous = { ...scope, from: new Date(scope.from.getTime() - length), to: scope.from }
  const page = Math.max(1, options.page ?? 1)
  const tz = scope.timezone

  const [current, before, days, [{ total }], responses] = await Promise.all([
    csatSummary(scope),
    csatSummary(previous),
    rows<{ day: string; positive: number; neutral: number; negative: number }>(sql`
      with picked as (
        select (r.created_at at time zone ${tz})::date as day, r.rating
        from csat_responses r join conversations c on c.id = r.conversation_id
        where ${conversationFilters(scope, { agentColumn: "r.assignee_id" })} and ${inRange("r.created_at", scope.from, scope.to)}
      ), days as (
        select generate_series((${scope.from.toISOString()}::timestamptz at time zone ${tz})::date, ((${scope.to.toISOString()}::timestamptz - interval '1 second') at time zone ${tz})::date, interval '1 day')::date as day
      )
      select d.day::text as day,
        count(p.rating) filter (where p.rating >= 4)::int as positive,
        count(p.rating) filter (where p.rating = 3)::int as neutral,
        count(p.rating) filter (where p.rating <= 2)::int as negative
      from days d left join picked p on p.day = d.day
      group by d.day order by d.day
    `),
    rows<{ total: number }>(sql`
      select count(*)::int as total from csat_responses r join conversations c on c.id = r.conversation_id where ${csatListWhere(scope, options)}
    `),
    csatResponseRows(scope, { ...options, limit: CSAT_PAGE_SIZE, offset: (page - 1) * CSAT_PAGE_SIZE }),
  ])

  return {
    range: { from: scope.from.toISOString(), to: scope.to.toISOString(), timezone: tz },
    summary: { current, previous: { responses: before.responses, satisfaction: before.satisfaction, responseRate: before.responseRate, average: before.average } },
    days,
    responses: { items: responses, total, page, pageSize: CSAT_PAGE_SIZE },
  }
}

export type CsatReport = Awaited<ReturnType<typeof csatReport>>

/** Start of the day `daysBack` days ago in the workspace's time zone, as a real instant. */
export function rangeForDays(days: number, timezone: string, now = new Date()) {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
  const [year, month, day] = local.split("-").map(Number)
  const startLocal = new Date(Date.UTC(year, month - 1, day - (days - 1)))
  return { from: zonedMidnight(startLocal, timezone), to: now }
}

/** Midnight (local) of the given calendar date in a time zone, as a UTC instant. */
export function zonedMidnight(date: Date, timezone: string) {
  const guess = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess)
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"))
  return new Date(guess.getTime() - (asLocal - guess.getTime()))
}
