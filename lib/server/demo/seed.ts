import "server-only"

import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm"
import type { PgInsertValue, PgTable } from "drizzle-orm/pg-core"

import { addBusinessMinutes, businessSecondsBetween, isOpenAt, nextOpening, zonedParts, zonedToUtc } from "@/lib/shared/business-hours"
import type { ConversationStatus, MessageStatus, Priority, WorkspaceSettings } from "@/lib/shared/types"

import { DUMMY_PASSWORD_HASH, encryptJson, hashPassword, randomToken } from "../crypto"
import { db, schema, type Tx } from "../db"
import { plainMentions } from "../services/conversations"
import { surveyUrl } from "../services/csat"
import { defer } from "../services/defer"
import { newPublicToken } from "../services/inboxes"
import { previewOf } from "../services/serialize"
import { deleteBlobs } from "../storage"
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_RESET_HOURS, type DemoRole } from "./accounts"
import {
  AMOUNTS,
  AREAS,
  BEANS,
  CANNED_RESPONSES,
  COMPANIES,
  CSAT_COMMENTS,
  CUSTOMERS,
  FIRST_NAMES,
  FOLDERS,
  INBOXES,
  KB_ARTICLES,
  KB_CATEGORIES,
  LABELS,
  LAST_NAMES,
  LIVE,
  MACROS,
  RULES,
  SETTINGS,
  SLA_POLICIES,
  TEAMMATES,
  TEAMS,
  TEMPLATES,
  TIMEZONE,
  TOWNS,
  WORKSPACE_NAME,
  type AgentKey,
  type CustomerKey,
  type InboxKey,
  type LabelKey,
  type LiveConversation,
  type Param,
  type RuleKey,
  type SlaKey,
  type TeamKey,
  type ThreadTemplate,
} from "./content"

/** Same number on every server instance, so concurrent demo sign-ins build the workspace once. */
const LOCK_KEY = 7_302_118_440
/** How far back the generated history goes, so reports and analytics have something to show. */
const HISTORY_DAYS = 60
/** The same random choices every time, so the demo looks the same after each reset. */
const SEED = 20_260_611

let demoPasswordHash: Promise<string> | undefined

export interface DemoWorkspace {
  workspaceId: string
  userIds: Record<DemoRole, string>
}

/** The demo workspace, built on the way if it's missing or a day old. Safe to call concurrently. */
export async function ensureDemoWorkspace(): Promise<DemoWorkspace> {
  const current = await currentDemo(db)
  if (current) return current
  // Hashing is slow on purpose, so it happens once per server, before the lock is taken.
  demoPasswordHash ??= hashPassword(DEMO_PASSWORD).catch((error) => {
    demoPasswordHash = undefined
    throw error
  })
  const passwordHash = await demoPasswordHash
  let leftovers: string[] = []
  const demo = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK_KEY}::bigint)`)
    const built = await currentDemo(tx)
    if (built) return built
    leftovers = await dropDemoWorkspaces(tx)
    return new DemoBuilder(new Date()).build(tx, passwordHash)
  })
  if (leftovers.length) defer(() => deleteBlobs(leftovers))
  return demo
}

/** With the demo turned off (DEMO_ACCOUNTS=off), clears away what's left of it. */
export async function removeDemoWorkspaces() {
  const leftovers = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK_KEY}::bigint)`)
    return dropDemoWorkspaces(tx)
  })
  await deleteBlobs(leftovers)
}

/**
 * Deletes the demo workspaces, which cascades to everything in them (demo sessions included).
 * Returns the Blob storage keys of their uploads, to delete once the transaction has committed.
 */
async function dropDemoWorkspaces(tx: Tx) {
  const old = await tx.select({ id: schema.workspaces.id }).from(schema.workspaces).where(eq(schema.workspaces.demo, true))
  if (!old.length) return []
  const ids = old.map((row) => row.id)
  const uploads = await tx
    .select({ key: schema.files.storageKey })
    .from(schema.files)
    .where(and(inArray(schema.files.workspaceId, ids), eq(schema.files.storage, "blob"), isNotNull(schema.files.storageKey)))
  await tx.delete(schema.workspaces).where(inArray(schema.workspaces.id, ids))
  return uploads.flatMap((row) => (row.key ? [row.key] : []))
}

async function currentDemo(tx: Tx): Promise<DemoWorkspace | null> {
  const [workspace] = await tx
    .select({ id: schema.workspaces.id, createdAt: schema.workspaces.createdAt })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.demo, true))
    .orderBy(desc(schema.workspaces.createdAt))
    .limit(1)
  if (!workspace || Date.now() - workspace.createdAt.getTime() >= DEMO_RESET_HOURS * 3_600_000) return null
  const members = await tx
    .select({ id: schema.users.id, email: schema.users.email, role: schema.memberships.role })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.workspaceId, workspace.id))
  const find = (role: DemoRole) => members.find((member) => member.email.toLowerCase() === DEMO_ACCOUNTS[role].email && member.role === role)?.id
  const admin = find("admin")
  const agent = find("agent")
  return admin && agent ? { workspaceId: workspace.id, userIds: { admin, agent } } : null
}

/* ───────────────────────────── Helpers ───────────────────────────── */

const uuid = () => crypto.randomUUID()
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000)
const firstName = (name: string) => name.split(" ")[0]
const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[]
const mapValues = <K extends string, V>(record: Record<K, unknown>, make: (key: K) => V) =>
  Object.fromEntries(keysOf(record).map((key) => [key, make(key)])) as Record<K, V>

/** Small, fast, seedable PRNG (mulberry32). */
function seeded(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  return {
    next,
    int,
    chance: (probability: number) => next() < probability,
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    weighted: <T>(items: readonly T[], weight: (item: T) => number) => {
      const total = items.reduce((sum, item) => sum + weight(item), 0)
      let roll = next() * total
      for (const item of items) {
        roll -= weight(item)
        if (roll < 0) return item
      }
      return items[items.length - 1]
    },
    digits: (count: number) => Array.from({ length: count }, () => int(0, 9)).join(""),
    /** Knuth's method; fine for the small means used here. */
    poisson: (mean: number) => {
      const limit = Math.exp(-mean)
      let k = 0
      let p = 1
      do {
        k++
        p *= next()
      } while (p > limit)
      return k - 1
    },
  }
}

/** Same format as the activity log uses, e.g. "Thu 9 Jan, 18:00". */
function formatInZone(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(date)
}

async function insertMany<T extends PgTable>(tx: Tx, table: T, rows: PgInsertValue<T>[], size = 400) {
  for (let start = 0; start < rows.length; start += size) await tx.insert(table).values(rows.slice(start, start + size))
}

/* ───────────────────────────── Builder ───────────────────────────── */

interface MessageSpec {
  id: string
  at: Date
  type: "incoming" | "outgoing" | "note" | "activity"
  senderType: "contact" | "user" | "system"
  senderId: string | null
  body: string
  attributes: Record<string, unknown>
  status: MessageStatus
  externalId: string | null
}

interface ConversationSpec {
  id: string
  inbox: InboxKey
  contactId: string
  contactName: string
  identityId: string
  subject: string
  status: ConversationStatus
  snoozedUntil: Date | null
  priority: Priority
  assignee: AgentKey | null
  team: TeamKey | null
  labels: LabelKey[]
  sla: SlaKey | null
  unread: number
  meta: Record<string, unknown>
  messages: MessageSpec[]
  resolvedAt: Date | null
  csat: { rating: number; comment: string } | null
  number: number
}

interface ContactSpec {
  id: string
  name: string
  email: string | null
  phone: string | null
  identities: Map<InboxKey, string>
}

interface PendingNotification {
  conversation: ConversationSpec
  user: AgentKey
  type: "assigned" | "mention" | "new_message" | "new_conversation"
  actor: AgentKey | null
  at: Date
  title: (number: number) => string
  body: string
}

type Insert<T extends PgTable> = PgInsertValue<T>

const SCHEDULE = SETTINGS.businessHours
const SUPPORT_ADDRESS = INBOXES.email.config.emailAddress as string
const CHAT_DELAYS = { quick: [2, 12], slower: [12, 45], slow: [45, 150] } as const
const JOINED_DAYS: Record<AgentKey, number> = { wanjiru: 420, baraka: 305, achieng: 212, faith: 160, kevin: 96 }
const INBOX_AGE_DAYS: Record<InboxKey, number> = { web: 410, email: 400, whatsapp: 330, instagram: 205, messenger: 190 }
const INBOX_WEIGHT: Record<InboxKey, number> = { web: 40, whatsapp: 30, email: 18, instagram: 6, messenger: 6 }
const HOUR_WEIGHT: Record<number, number> = {
  6: 1, 7: 3, 8: 6, 9: 8, 10: 8, 11: 7, 12: 6, 13: 6, 14: 6, 15: 6, 16: 6, 17: 5, 18: 5, 19: 5, 20: 5, 21: 3, 22: 2,
}
const PLANS = ["Mlima Espresso, 1 kg monthly", "Kirinyaga AA, 500 g monthly", "Nyeri Peaberry, 500 g fortnightly", "Mlima Espresso, 500 g fortnightly"]

class DemoBuilder {
  private readonly random = seeded(SEED)
  private readonly workspaceId = uuid()
  private readonly teamIds = mapValues(TEAMS, () => uuid())
  private readonly slaIds = mapValues(SLA_POLICIES, () => uuid())
  private readonly inboxIds = mapValues(INBOXES, () => uuid())
  private readonly labelIds = mapValues(LABELS, () => uuid())
  private readonly ruleIds = mapValues(RULES, () => uuid())
  private agentIds = {} as Record<AgentKey, string>

  private readonly contacts: Insert<typeof schema.contacts>[] = []
  private readonly identities: Insert<typeof schema.contactIdentities>[] = []
  private readonly contactNotes: Insert<typeof schema.contactNotes>[] = []
  private readonly conversations: ConversationSpec[] = []
  private readonly mentions: Insert<typeof schema.mentions>[] = []
  private readonly notifications: PendingNotification[] = []
  private readonly generated: (ContactSpec & { inbox: InboxKey })[] = []
  private readonly usedEmails = new Set<string>()
  private readonly usedIdentifiers = new Set<string>(Object.values(CUSTOMERS).flatMap((customer) => ("identifier" in customer ? [customer.identifier] : [])))

  constructor(private readonly now: Date) {}

  private ago(minutes: number) {
    return new Date(this.now.getTime() - minutes * 60_000)
  }

  async build(tx: Tx, passwordHash: string): Promise<DemoWorkspace> {
    this.agentIds = await upsertTeammates(tx, passwordHash, this.now)

    for (const item of LIVE) this.conversations.push(this.live(item))
    for (let daysAgo = HISTORY_DAYS; daysAgo >= 1; daysAgo--) {
      const weekday = this.weekdayOf(daysAgo)
      // A busy small shop: quieter weekends, and slowly growing over the two months.
      const mean = (weekday === 0 ? 2 : weekday === 6 ? 3.4 : 6.5) * (0.8 + 0.4 * (1 - daysAgo / HISTORY_DAYS))
      const count = this.random.poisson(mean)
      for (let index = 0; index < count; index++) {
        const conversation = this.history(daysAgo)
        if (conversation) this.conversations.push(conversation)
      }
    }
    this.conversations.sort((a, b) => a.messages[0].at.getTime() - b.messages[0].at.getTime())
    this.conversations.forEach((conversation, index) => (conversation.number = index + 1))

    await this.insert(tx)
    return { workspaceId: this.workspaceId, userIds: { admin: this.agentIds.wanjiru, agent: this.agentIds.baraka } }
  }

  /* ─────────── Calendar ─────────── */

  private localDate(daysAgo: number) {
    const today = zonedParts(this.now, TIMEZONE)
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day - daysAgo))
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay() }
  }

  private weekdayOf(daysAgo: number) {
    return this.localDate(daysAgo).weekday
  }

  private atLocal(daysAgo: number, hour: number, minute: number) {
    const date = this.localDate(daysAgo)
    return zonedToUtc(date.year, date.month, date.day, hour, minute, TIMEZONE)
  }

  private isWeekend(date: Date) {
    const weekday = zonedParts(date, TIMEZONE).weekday
    return weekday === 0 || weekday === 6
  }

  /* ─────────── Contacts ─────────── */

  private identityFor(contact: ContactSpec, inbox: InboxKey, sourceId: string, createdAt: Date) {
    const existing = contact.identities.get(inbox)
    if (existing) return existing
    const id = uuid()
    contact.identities.set(inbox, id)
    this.identities.push({ id, workspaceId: this.workspaceId, contactId: contact.id, inboxId: this.inboxIds[inbox], sourceId, createdAt })
    return id
  }

  private sourceIdFor(contact: ContactSpec, inbox: InboxKey, identifier: string | null, verified: boolean) {
    switch (inbox) {
      case "web":
        return verified && identifier ? `user:${identifier}` : uuid()
      case "email":
        return contact.email ?? `${uuid()}@example.com`
      case "whatsapp":
        return (contact.phone ?? `+2547${this.random.digits(8)}`).replace(/\D/g, "")
      case "instagram":
        return `1784${this.random.digits(13)}`
      case "messenger":
        return `2${this.random.digits(15)}`
    }
  }

  private liveContacts = new Map<CustomerKey, ContactSpec>()

  private liveContact(key: CustomerKey): ContactSpec {
    const existing = this.liveContacts.get(key)
    if (existing) return existing
    const customer: (typeof CUSTOMERS)[CustomerKey] = CUSTOMERS[key]
    const field = <F extends string>(name: F) => (name in customer ? (customer as Record<string, unknown>)[name] : undefined)
    const contact: ContactSpec = {
      id: uuid(),
      name: customer.name,
      email: (field("email") as string | undefined) ?? null,
      phone: (field("phone") as string | undefined) ?? null,
      identities: new Map(),
    }
    const createdAt = this.ago(customer.since * 1440 + 180)
    this.contacts.push({
      id: contact.id,
      workspaceId: this.workspaceId,
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      identifier: (field("identifier") as string | undefined) ?? null,
      company: (field("company") as string | undefined) ?? "",
      location: (field("location") as string | undefined) ?? "",
      customAttributes: (field("attributes") as Record<string, string> | undefined) ?? {},
      createdAt,
    })
    const note = field("note") as { by: AgentKey; text: string; daysAgo: number } | undefined
    if (note) {
      this.contactNotes.push({
        workspaceId: this.workspaceId,
        contactId: contact.id,
        authorId: this.agentIds[note.by],
        body: note.text,
        createdAt: this.ago(note.daysAgo * 1440 + 95),
      })
    }
    this.liveContacts.set(key, contact)
    return contact
  }

  private uniqueEmail(first: string, last: string, company: string) {
    const clean = (value: string) =>
      value
        .normalize("NFKD")
        .replace(/[^a-zA-Z]/g, "")
        .toLowerCase()
    const f = clean(first)
    const l = clean(last)
    const domain = company ? `${clean(company)}.example` : this.random.pick(["example.com", "example.net", "example.org"])
    const options = company
      ? [`${f}@${domain}`, `${f}.${l}@${domain}`]
      : [`${f}.${l}@${domain}`, `${f}${l[0]}@${domain}`, `${f}.${l}${this.random.int(10, 99)}@${domain}`, `${f[0]}${l}@${domain}`]
    const candidate = options.find((option) => !this.usedEmails.has(option)) ?? `${f}.${l}.${this.random.digits(3)}@${domain}`
    this.usedEmails.add(candidate)
    return candidate
  }

  private phone() {
    return this.random.chance(0.85) ? `+2547${this.random.digits(8)}` : `+2541${this.random.digits(8)}`
  }

  private historyContact(inbox: InboxKey, template: ThreadTemplate, at: Date): ContactSpec {
    const regulars = this.generated.filter((contact) => contact.inbox === inbox)
    if (regulars.length > 6 && template.owner !== "wholesale" && this.random.chance(0.3)) return this.random.pick(regulars)

    const first = this.random.pick(FIRST_NAMES)
    const last = this.random.pick(LAST_NAMES)
    const company = template.owner === "wholesale" ? this.random.pick(COMPANIES) : ""
    const wantsEmail = inbox === "web" || inbox === "email" || (inbox === "whatsapp" && this.random.chance(0.25))
    const email = wantsEmail ? this.uniqueEmail(first, last, company) : null
    const phone = inbox === "whatsapp" || (inbox !== "instagram" && inbox !== "messenger" && this.random.chance(0.35)) ? this.phone() : null
    let identifier: string | null = null
    if (inbox === "web" && this.random.chance(0.3)) {
      do identifier = String(this.random.int(1000, 4999))
      while (this.usedIdentifiers.has(identifier))
      this.usedIdentifiers.add(identifier)
    }
    const subscriber = template.labels.includes("subscription") || this.random.chance(0.15)
    const contact = { id: uuid(), name: `${first} ${last}`, email, phone, identities: new Map<InboxKey, string>(), inbox }
    this.contacts.push({
      id: contact.id,
      workspaceId: this.workspaceId,
      name: contact.name,
      email,
      phone,
      identifier,
      company,
      location: this.random.chance(0.75) ? `${this.random.pick(AREAS)}, Nairobi` : this.random.pick(TOWNS),
      customAttributes: subscriber ? { plan: this.random.pick(PLANS) } : {},
      createdAt: addMinutes(at, -this.random.int(5, subscriber || identifier ? 400 * 1440 : 30 * 1440)),
    })
    this.identityFor(contact, inbox, this.sourceIdFor(contact, inbox, identifier, Boolean(identifier)), at)
    this.generated.push(contact)
    return contact
  }

  /* ─────────── Messages ─────────── */

  private message(at: Date, fields: Partial<MessageSpec> & Pick<MessageSpec, "type" | "senderType" | "body">): MessageSpec {
    return { id: uuid(), at, senderId: null, attributes: {}, status: "sent", externalId: null, ...fields }
  }

  private activity(at: Date, text: string, by?: AgentKey | RuleKey) {
    const attributes = by && by in TEAMMATES ? { actorId: this.agentIds[by as AgentKey] } : { automationRuleId: by && by in RULES ? this.ruleIds[by as RuleKey] : null }
    return this.message(at, { type: "activity", senderType: "system", body: text, attributes })
  }

  private emailAttributes(contact: ContactSpec, subject: string, reply: boolean) {
    return {
      email: {
        subject: reply ? `Re: ${subject}` : subject,
        from: `${contact.name} <${contact.email}>`,
        to: [SUPPORT_ADDRESS],
        cc: [],
        messageId: `<${randomToken(12)}@${contact.email?.split("@")[1] ?? "example.com"}>`,
        inReplyTo: null,
        references: [],
        hasQuotedText: false,
      },
    }
  }

  private survey(at: Date, conversationId: string, inbox: InboxKey, response: { rating: number; comment: string } | null) {
    const question = SETTINGS.csat.question
    return this.message(at, {
      type: "outgoing",
      senderType: "system",
      body: inbox === "web" ? question : `${question} It takes a few seconds: ${surveyUrl(conversationId)}`,
      attributes: { automated: true, csat: response ? { rating: response.rating, comment: response.comment } : { rating: null, comment: null } },
      status: inbox === "web" || inbox === "email" ? "sent" : "read",
    })
  }

  /** "@wanjiru" in a note becomes a real mention of that teammate. */
  private withMentions(text: string) {
    const mentioned: AgentKey[] = []
    const body = text.replace(/@(wanjiru|baraka|achieng|faith|kevin)\b/g, (_, key: AgentKey) => {
      mentioned.push(key)
      return `@[${TEAMMATES[key].name}](mention:${this.agentIds[key]})`
    })
    return { body, mentioned }
  }

  /** Read once the customer has answered after it; delivered while it's the latest word. */
  private applyChannelStatuses(conversation: ConversationSpec, latest: MessageStatus) {
    if (conversation.inbox === "web" || conversation.inbox === "email") return
    conversation.messages.forEach((message, index) => {
      if (message.type !== "outgoing" || message.senderType !== "user") return
      const answered = conversation.messages.slice(index + 1).some((later) => later.type === "incoming")
      message.status = answered ? "read" : latest
    })
  }

  /* ─────────── Hand-written conversations ─────────── */

  private live(item: LiveConversation): ConversationSpec {
    const contact = this.liveContact(item.customer)
    const customer: (typeof CUSTOMERS)[CustomerKey] = CUSTOMERS[item.customer]
    const identifier = "identifier" in customer ? customer.identifier : null
    const verified = "verified" in customer && customer.verified
    const startedAt = this.ago(item.lines[0].ago)
    const identityId = this.identityFor(contact, item.inbox, this.sourceIdFor(contact, item.inbox, identifier, verified), startedAt)
    const snoozedUntil = item.snoozeHours ? new Date(Math.ceil((this.now.getTime() + item.snoozeHours * 3_600_000) / 3_600_000) * 3_600_000) : null
    const conversation: ConversationSpec = {
      id: uuid(),
      inbox: item.inbox,
      contactId: contact.id,
      contactName: contact.name,
      identityId,
      subject: item.subject ?? "",
      status: item.status,
      snoozedUntil,
      priority: item.priority ?? "none",
      assignee: item.assignee ?? null,
      team: item.team ?? null,
      labels: item.labels ?? [],
      sla: item.sla ?? null,
      unread: item.unread ?? 0,
      meta: item.page ? { pageUrl: item.page.url, pageTitle: item.page.title, browser: item.page.browser, ...(item.page.referrer ? { referrer: item.page.referrer } : {}) } : {},
      messages: [],
      resolvedAt: null,
      csat: item.csat ?? null,
      number: 0,
    }

    let customerMessages = 0
    item.lines.forEach((line, index) => {
      // A second apart keeps lines from the same minute in the order they're written.
      const at = new Date(this.now.getTime() - line.ago * 60_000 + index * 1000)
      if (line.kind === "activity") {
        const text = line.text.replace("{snooze}", snoozedUntil ? formatInZone(snoozedUntil, TIMEZONE) : "")
        conversation.messages.push(this.activity(at, text, line.by))
        if (text.endsWith("resolved this conversation")) conversation.resolvedAt = at
        this.notifyFromActivity(conversation, text, line.by, at)
        return
      }
      if (line.kind === "note") {
        const author = line.from as AgentKey
        const { body, mentioned } = this.withMentions(line.text)
        const note = this.message(at, { type: "note", senderType: "user", senderId: this.agentIds[author], body })
        conversation.messages.push(note)
        for (const key of new Set(mentioned)) {
          if (key === author) continue
          this.mentions.push({ workspaceId: this.workspaceId, messageId: note.id, conversationId: conversation.id, userId: this.agentIds[key], createdAt: at })
          this.notifications.push({
            conversation,
            user: key,
            type: "mention",
            actor: author,
            at,
            title: (number) => `${TEAMMATES[author].name} mentioned you in #${number}`,
            body: previewOf(plainMentions(body)),
          })
        }
        return
      }
      if (line.from === "customer") {
        conversation.messages.push(
          this.message(at, {
            type: "incoming",
            senderType: "contact",
            senderId: contact.id,
            body: line.text,
            attributes: item.inbox === "email" ? this.emailAttributes(contact, conversation.subject, customerMessages > 0) : {},
          })
        )
        customerMessages++
        return
      }
      if (line.from === "auto") {
        conversation.messages.push(this.survey(at, conversation.id, item.inbox, item.csat ?? null))
        return
      }
      conversation.messages.push(
        this.message(at, {
          type: "outgoing",
          senderType: "user",
          senderId: this.agentIds[line.from],
          body: line.text,
          externalId: item.inbox === "email" ? `<${randomToken(12)}@${SUPPORT_ADDRESS.split("@")[1]}>` : null,
        })
      )
    })
    this.applyChannelStatuses(conversation, item.replyStatus ?? "delivered")

    // The assignee hears about the customer's latest message if they haven't opened it yet.
    const lastIncoming = conversation.messages.findLast((message) => message.type === "incoming")
    if (conversation.unread && conversation.assignee && lastIncoming && conversation.messages.indexOf(lastIncoming) > 0) {
      this.notifications.push({
        conversation,
        user: conversation.assignee,
        type: "new_message",
        actor: null,
        at: lastIncoming.at,
        title: () => `${contact.name} replied`,
        body: previewOf(lastIncoming.body),
      })
    }
    return conversation
  }

  private notifyFromActivity(conversation: ConversationSpec, text: string, by: AgentKey | RuleKey | undefined, at: Date) {
    const automatic = /^Assigned to (.+) automatically$/.exec(text)
    const manual = /^(.+) assigned this to (.+)$/.exec(text)
    const assigneeName = automatic?.[1] ?? manual?.[2]
    const user = keysOf(TEAMMATES).find((key) => TEAMMATES[key].name === assigneeName)
    if (!user) return
    const actor = by && by in TEAMMATES ? (by as AgentKey) : null
    const first = conversation.messages.find((message) => message.type === "incoming")
    if (automatic) {
      this.notifications.push({
        conversation,
        user,
        type: "new_conversation",
        actor: null,
        at,
        title: () => `New conversation from ${conversation.contactName} assigned to you`,
        body: previewOf(first?.body ?? ""),
      })
    } else if (actor) {
      this.notifications.push({ conversation, user, type: "assigned", actor, at, title: (number) => `${TEAMMATES[actor].name} assigned #${number} to you`, body: "" })
    }
  }

  /* ─────────── Generated history ─────────── */

  private assigneeFor(template: ThreadTemplate, inbox: InboxKey, at: Date): AgentKey {
    const social = inbox === "instagram" || inbox === "messenger"
    const weekend = this.isWeekend(at)
    if (weekend && inbox !== "email" && this.random.chance(0.85)) return "kevin"
    if (template.owner === "billing" && !social) return this.random.chance(0.85) ? "faith" : "wanjiru"
    if (template.owner === "wholesale" && !social) return this.random.chance(0.9) ? "achieng" : "wanjiru"
    const roll = this.random.next()
    if (social) return roll < 0.55 ? "baraka" : roll < 0.9 ? "wanjiru" : "kevin"
    return roll < 0.6 ? "baraka" : roll < 0.82 ? "wanjiru" : roll < 0.92 ? "faith" : "kevin"
  }

  /** When a teammate gets to a message: minutes in office hours; Kevin covers chat out of hours; otherwise next opening. */
  private replyAfter(after: Date, agent: AgentKey, inbox: InboxKey) {
    const roll = this.random.next()
    const [min, max] = roll < 0.68 ? CHAT_DELAYS.quick : roll < 0.9 ? CHAT_DELAYS.slower : CHAT_DELAYS.slow
    const extra = inbox === "email" ? this.random.int(10, 90) : 0
    if (isOpenAt(after, SCHEDULE, TIMEZONE)) return addMinutes(after, this.random.int(min, max) + extra)
    if (agent === "kevin" && inbox !== "email") return addMinutes(after, this.random.int(8, 95))
    return addMinutes(nextOpening(after, SCHEDULE, TIMEZONE) ?? after, this.random.int(4, 50) + extra)
  }

  private customerAfter(after: Date, inbox: InboxKey) {
    if (inbox === "email") return addMinutes(after, this.random.int(25, 300))
    return addMinutes(after, this.random.chance(0.75) ? this.random.int(1, 18) : this.random.int(18, 140))
  }

  private history(daysAgo: number): ConversationSpec | null {
    const random = this.random
    const hour = random.weighted(Object.keys(HOUR_WEIGHT).map(Number), (value) => HOUR_WEIGHT[value])
    const createdAt = this.atLocal(daysAgo, hour, random.int(0, 59))
    const template = random.weighted(TEMPLATES, (candidate) => candidate.weight)
    const inbox = random.weighted(template.inboxes, (candidate) => INBOX_WEIGHT[candidate])
    const contact = this.historyContact(inbox, template, createdAt)
    const identityId = this.identityFor(contact, inbox, this.sourceIdFor(contact, inbox, null, false), createdAt)
    const closed = !isOpenAt(createdAt, SCHEDULE, TIMEZONE)
    let assignee = this.assigneeFor(template, inbox, createdAt)
    if (inbox === "whatsapp" && closed) assignee = "kevin"
    const agentName = TEAMMATES[assignee].name
    const first = firstName(contact.name)
    const team: TeamKey | null = template.owner === "billing" ? "billing" : template.owner === "wholesale" ? "wholesale" : template.owner === "orders" && random.chance(0.6) ? "orders" : null

    const order = `MC-${20_030 + Math.round((HISTORY_DAYS - daysAgo) * 14.5) + random.int(0, 13)}`
    const values: Record<string, string> = {
      first,
      agent: firstName(agentName),
      order,
      area: random.pick(AREAS),
      town: random.pick(TOWNS),
      code: `${random.pick(["S", "T"])}${Array.from({ length: 9 }, () => random.pick([..."ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"])).join("")}`,
      amount: random.pick(AMOUNTS),
      tracking: `CX${random.digits(8)}`,
      bean: random.pick(BEANS),
    }
    const fill = (text: string) => text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
    const subject = inbox === "email" ? fill(template.subjects ? random.pick(template.subjects) : template.turns[0][0]).slice(0, 80) : ""

    const conversation: ConversationSpec = {
      id: uuid(),
      inbox,
      contactId: contact.id,
      contactName: contact.name,
      identityId,
      subject,
      status: "resolved",
      snoozedUntil: null,
      priority: random.chance(0.08) ? random.pick(["low", "medium", "high"] as const) : "none",
      assignee,
      team,
      labels: [...template.labels],
      sla: template.owner === "wholesale" ? "wholesale" : "standard",
      unread: 0,
      meta: inbox === "web" ? this.pageMeta(template) : {},
      messages: [],
      resolvedAt: null,
      csat: null,
      number: 0,
    }

    /** Labels already added, plus "assigned" and "team" once those have been logged. */
    const done = new Set<string>()
    const say = (text: string, from: "customer" | "agent") => {
      if (inbox !== "email") return text
      if (from === "customer") return `${text}\n\n${random.pick(["", "Thanks,\n", "Regards,\n"])}${first}`
      const rest = text.replace(/^Hi [^,!]+[,!]\s*/, "")
      return `Hi ${first},\n\n${rest.charAt(0).toUpperCase()}${rest.slice(1)}\n\n${firstName(agentName)}`
    }

    let at = createdAt
    let replies = 0
    template.turns.forEach((turn, index) => {
      const text = fill(random.pick(turn))
      if (index % 2 === 0) {
        if (index > 0) at = this.customerAfter(at, inbox)
        conversation.messages.push(
          this.message(at, {
            type: "incoming",
            senderType: "contact",
            senderId: contact.id,
            body: say(text, "customer"),
            attributes: inbox === "email" ? this.emailAttributes(contact, subject, index > 0) : {},
          })
        )
        if (index === 0) this.openingActivity(conversation, at, assignee, text, subject, done)
        const lowered = text.toLowerCase()
        if (!done.has("refund") && RULES.refunds.conditions[1].values.some((value) => typeof value === "string" && lowered.includes(value))) {
          conversation.messages.push(this.activity(addMinutes(at, 0.05), `Automation “${RULES.refunds.name}” added label refund`, "refunds"))
          done.add("refund")
          if (!conversation.labels.includes("refund")) conversation.labels.push("refund")
        }
        return
      }
      at = this.replyAfter(at, assignee, inbox)
      conversation.messages.push(
        this.message(at, {
          type: "outgoing",
          senderType: "user",
          senderId: this.agentIds[assignee],
          body: say(text, "agent"),
          externalId: inbox === "email" ? `<${randomToken(12)}@${SUPPORT_ADDRESS.split("@")[1]}>` : null,
        })
      )
      if (replies++ === 0) this.firstReplyActivity(conversation, at, assignee, done)
    })

    // Most conversations are closed straight away; some are left open for a few hours first.
    let resolvedAt = isOpenAt(at, SCHEDULE, TIMEZONE) || assignee === "kevin" ? addMinutes(at, random.int(1, 25)) : addMinutes(nextOpening(at, SCHEDULE, TIMEZONE) ?? at, random.int(3, 30))
    if (random.chance(0.12)) resolvedAt = addMinutes(resolvedAt, random.int(60, 360))
    if (resolvedAt > this.ago(15)) return null
    conversation.resolvedAt = resolvedAt
    conversation.messages.push(this.activity(resolvedAt, `${agentName} resolved this conversation`, assignee))

    const answered = random.chance(inbox === "web" ? 0.55 : 0.35)
    if (answered) {
      const firstReply = conversation.messages.find((message) => message.type === "outgoing")!.at
      const waited = (firstReply.getTime() - createdAt.getTime()) / 60_000
      const ratings = waited < 30 ? [70, 22, 5, 2, 1] : waited < 240 ? [50, 30, 12, 5, 3] : [30, 30, 20, 12, 8]
      const rating = 5 - random.weighted([0, 1, 2, 3, 4], (index) => ratings[index])
      conversation.csat = { rating, comment: random.pick(CSAT_COMMENTS[rating]).replace("{agent}", firstName(agentName)) }
    }
    conversation.messages.push(this.survey(addMinutes(resolvedAt, 0.02), conversation.id, inbox, conversation.csat))
    this.applyChannelStatuses(conversation, "read")
    return conversation
  }

  private pageMeta(template: ThreadTemplate) {
    const pages: Record<string, [string, string]> = {
      delivery: ["/account/orders", "Your orders · Mlima Coffee"],
      subscription: ["/account/subscription", "Your subscription · Mlima Coffee"],
      billing: ["/checkout/payment", "Payment · Mlima Coffee"],
      refund: ["/account/orders", "Your orders · Mlima Coffee"],
      wholesale: ["/wholesale", "Wholesale · Mlima Coffee"],
      website: ["/checkout", "Checkout · Mlima Coffee"],
    }
    const [path, title] = pages[template.labels[0] ?? ""] ?? this.random.pick<[string, string]>([
      ["/shop", "Shop · Mlima Coffee"],
      ["/shop/kirinyaga-aa", "Kirinyaga AA · Mlima Coffee"],
      ["/brew-guides", "Brew guides · Mlima Coffee"],
      ["/", "Mlima Coffee · Specialty coffee roasted in Nairobi"],
    ])
    const browser = this.random.pick(["Chrome on Android", "Chrome on Android", "Safari on iPhone", "Chrome on Windows", "Safari on Mac", "Edge on Windows", "Firefox on Windows"])
    return { pageUrl: `https://mlimacoffee.example${path}`, pageTitle: title, browser }
  }

  /** What happens as the conversation arrives: the away message, rules, then auto-assignment. */
  private openingActivity(conversation: ConversationSpec, at: Date, assignee: AgentKey, text: string, subject: string, done: Set<string>) {
    const name = TEAMMATES[assignee].name
    const closed = !isOpenAt(at, SCHEDULE, TIMEZONE)
    let moment = at
    const next = () => (moment = addMinutes(moment, 0.02))
    if (closed) {
      conversation.messages.push(
        this.message(next(), {
          type: "outgoing",
          senderType: "system",
          body: SETTINGS.awayMessage.text,
          attributes: { automated: true },
          status: conversation.inbox === "web" || conversation.inbox === "email" ? "sent" : "read",
        })
      )
    }
    const routed = RULES.wholesale.conditions.some((condition) =>
      condition.values.some((value) => typeof value === "string" && (condition.attribute === "subject" ? subject : text).toLowerCase().includes(value))
    )
    if (routed && conversation.team === "wholesale") {
      const rule = `Automation “${RULES.wholesale.name}”`
      conversation.messages.push(this.activity(next(), `${rule} moved this to the Wholesale team`, "wholesale"))
      conversation.messages.push(this.activity(next(), `${rule} added label wholesale`, "wholesale"))
      conversation.messages.push(this.activity(next(), `${rule} applied an SLA policy`, "wholesale"))
      done.add("wholesale").add("team")
    }
    if (conversation.inbox === "whatsapp" && closed) {
      conversation.messages.push(this.activity(next(), `Automation “${RULES.weekend.name}” assigned this to ${name}`, "weekend"))
      done.add("assigned")
    } else if (INBOXES[conversation.inbox].autoAssign) {
      conversation.messages.push(this.activity(next(), `Assigned to ${name} automatically`))
      done.add("assigned")
    }
  }

  /** What the teammate tidies up when they first answer: take it, file it, label it. */
  private firstReplyActivity(conversation: ConversationSpec, at: Date, assignee: AgentKey, done: Set<string>) {
    const name = TEAMMATES[assignee].name
    let moment = at
    const next = () => (moment = addMinutes(moment, 0.02))
    if (!done.has("assigned")) conversation.messages.push(this.activity(next(), `${name} self-assigned this conversation`, assignee))
    if (conversation.team && !done.has("team")) conversation.messages.push(this.activity(next(), `${name} moved this to the ${TEAMS[conversation.team].name} team`, assignee))
    const labels = conversation.labels.filter((label) => !done.has(label))
    if (labels.length) {
      conversation.messages.push(this.activity(next(), `${name} added ${labels.length === 1 ? "label" : "labels"} ${labels.map((label) => LABELS[label].name).join(", ")}`, assignee))
    }
  }

  /* ─────────── Rows ─────────── */

  private resolve(param: Param) {
    if (typeof param === "string") return param
    if ("label" in param) return this.labelIds[param.label]
    if ("team" in param) return this.teamIds[param.team]
    if ("agent" in param) return this.agentIds[param.agent]
    return this.slaIds[param.sla]
  }

  private conversationRow(conversation: ConversationSpec) {
    const messages = conversation.messages
    const createdAt = messages[0].at
    const visible = messages.filter((message) => message.type === "incoming" || message.type === "outgoing")
    const last = visible.at(-1) ?? messages[0]
    const teamReplies = visible.filter((message) => message.type === "outgoing" && message.senderType === "user")
    const lastReply = teamReplies.at(-1)
    const waitingFrom = visible.find((message) => message.type === "incoming" && (!lastReply || message.at > lastReply.at))
    const waitingSince = conversation.status !== "resolved" && waitingFrom ? waitingFrom.at : null
    const firstReplyAt = teamReplies[0]?.at ?? null
    const policy = conversation.sla ? SLA_POLICIES[conversation.sla] : null
    const due = (from: Date, minutes: number) => addBusinessMinutes(from, minutes, SCHEDULE, TIMEZONE)
    const incoming = visible.filter((message) => message.type === "incoming")
    const unseen = conversation.unread ? incoming.slice(-conversation.unread)[0] : null
    const survey = messages.find((message) => "csat" in message.attributes)
    const lastOutgoing = visible.findLast((message) => message.type === "outgoing")
    return {
      id: conversation.id,
      workspaceId: this.workspaceId,
      number: conversation.number,
      inboxId: this.inboxIds[conversation.inbox],
      contactId: conversation.contactId,
      contactIdentityId: conversation.identityId,
      subject: conversation.subject,
      status: conversation.status,
      snoozedUntil: conversation.snoozedUntil,
      priority: conversation.priority,
      assigneeId: conversation.assignee ? this.agentIds[conversation.assignee] : null,
      teamId: conversation.team ? this.teamIds[conversation.team] : null,
      unreadCount: conversation.unread,
      lastMessageAt: last.at,
      lastMessagePreview: previewOf(last.body),
      lastIncomingAt: incoming.at(-1)?.at ?? null,
      waitingSince,
      firstReplyAt,
      resolvedAt: conversation.resolvedAt,
      agentLastSeenAt: unseen ? new Date(unseen.at.getTime() - 1000) : messages.at(-1)!.at,
      contactLastSeenAt:
        conversation.inbox === "web"
          ? new Date(Math.min(this.now.getTime(), Math.max(incoming.at(-1)?.at.getTime() ?? createdAt.getTime(), (lastOutgoing?.at.getTime() ?? 0) + 20_000)))
          : null,
      slaPolicyId: conversation.sla ? this.slaIds[conversation.sla] : null,
      firstResponseDueAt: policy ? due(createdAt, policy.first) : null,
      nextResponseDueAt: policy && firstReplyAt && waitingSince ? due(waitingSince, policy.next) : null,
      resolutionDueAt: policy ? due(createdAt, policy.resolution) : null,
      csatSentAt: survey?.at ?? null,
      meta: conversation.meta,
      createdAt,
      updatedAt: messages.at(-1)!.at,
    } satisfies Insert<typeof schema.conversations>
  }

  /** The same timing records the live app writes: first response, each reply after a wait, resolution. */
  private reportEvents(conversation: ConversationSpec) {
    const createdAt = conversation.messages[0].at
    const base = {
      workspaceId: this.workspaceId,
      conversationId: conversation.id,
      inboxId: this.inboxIds[conversation.inbox],
      teamId: conversation.team ? this.teamIds[conversation.team] : null,
    }
    const event = (name: "first_response" | "reply" | "resolution", start: Date, end: Date, userId: string | null) => ({
      ...base,
      name,
      userId,
      value: Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000)),
      valueBusinessHours: businessSecondsBetween(start, end, SCHEDULE, TIMEZONE),
      startedAt: start,
      endedAt: end,
    })
    const rows: Insert<typeof schema.reportEvents>[] = []
    let replied = false
    let waitingSince: Date | null = null
    for (const message of conversation.messages) {
      if (message.type === "incoming") {
        if (replied && !waitingSince) waitingSince = message.at
        continue
      }
      if (message.type !== "outgoing" || message.senderType !== "user") continue
      if (!replied) rows.push(event("first_response", createdAt, message.at, message.senderId))
      else if (waitingSince) rows.push(event("reply", waitingSince, message.at, message.senderId))
      replied = true
      waitingSince = null
    }
    if (conversation.resolvedAt) rows.push(event("resolution", createdAt, conversation.resolvedAt, conversation.assignee ? this.agentIds[conversation.assignee] : null))
    return rows
  }

  /** Seen once they've done something in the conversation since; otherwise only if it's a few hours old. */
  private readAt(notification: PendingNotification) {
    const userId = this.agentIds[notification.user]
    const acted = notification.conversation.messages.find(
      (message) => message.at > notification.at && (message.senderId === userId || message.attributes.actorId === userId)
    )
    if (acted) return acted.at
    return notification.at > this.ago(180) ? null : addMinutes(notification.at, 7)
  }

  private async insert(tx: Tx) {
    const workspaceId = this.workspaceId
    const ago = (minutes: number) => this.ago(minutes)
    const settings: Partial<WorkspaceSettings> = { ...SETTINGS, defaultSlaPolicyId: this.slaIds.standard }

    await tx.insert(schema.workspaces).values({
      id: workspaceId,
      name: WORKSPACE_NAME,
      slug: await freeSlug(tx),
      timezone: TIMEZONE,
      demo: true,
      settings,
      conversationSeq: this.conversations.length,
      createdAt: this.now,
    })
    await tx.insert(schema.memberships).values(
      keysOf(TEAMMATES).map((key) => ({
        workspaceId,
        userId: this.agentIds[key],
        role: TEAMMATES[key].role,
        availability: TEAMMATES[key].availability,
        lastSeenAt: ago(TEAMMATES[key].lastSeen),
        createdAt: ago(JOINED_DAYS[key] * 1440),
      }))
    )
    await tx.insert(schema.teams).values(
      keysOf(TEAMS).map((key) => ({ id: this.teamIds[key], workspaceId, name: TEAMS[key].name, description: TEAMS[key].description, createdAt: ago(380 * 1440) }))
    )
    await tx.insert(schema.teamMembers).values(keysOf(TEAMS).flatMap((key) => TEAMS[key].members.map((member) => ({ teamId: this.teamIds[key], userId: this.agentIds[member] }))))
    await tx.insert(schema.slaPolicies).values(
      keysOf(SLA_POLICIES).map((key) => ({
        id: this.slaIds[key],
        workspaceId,
        name: SLA_POLICIES[key].name,
        description: SLA_POLICIES[key].description,
        firstResponseMinutes: SLA_POLICIES[key].first,
        nextResponseMinutes: SLA_POLICIES[key].next,
        resolutionMinutes: SLA_POLICIES[key].resolution,
        businessHoursOnly: true,
        createdAt: ago(300 * 1440),
      }))
    )
    await tx.insert(schema.inboxes).values(
      keysOf(INBOXES).map((key) => {
        const inbox = INBOXES[key]
        return {
          id: this.inboxIds[key],
          workspaceId,
          name: inbox.name,
          channel: inbox.channel,
          config: inbox.config,
          secrets: inbox.secrets.length ? encryptJson(Object.fromEntries(inbox.secrets.map((name) => [name, randomToken(24)]))) : "",
          publicToken: newPublicToken(),
          autoAssign: inbox.autoAssign,
          createdAt: ago(INBOX_AGE_DAYS[key] * 1440),
        }
      })
    )
    await tx.insert(schema.inboxMembers).values(keysOf(INBOXES).flatMap((key) => INBOXES[key].members.map((member) => ({ inboxId: this.inboxIds[key], userId: this.agentIds[member] }))))
    await tx.insert(schema.labels).values(keysOf(LABELS).map((key) => ({ id: this.labelIds[key], workspaceId, ...LABELS[key], createdAt: ago(370 * 1440) })))
    await tx.insert(schema.cannedResponses).values(
      CANNED_RESPONSES.map((reply, index) => ({ workspaceId, shortCode: reply.shortCode, content: reply.content, pinned: reply.pinned ?? false, createdAt: ago((360 - index * 20) * 1440) }))
    )

    const conversations = this.conversations.map((conversation) => this.conversationRow(conversation))
    const lastActivity = new Map<string, Date>()
    for (const row of conversations) {
      const previous = lastActivity.get(row.contactId)
      if (!previous || row.lastMessageAt > previous) lastActivity.set(row.contactId, row.lastMessageAt)
    }
    await insertMany(
      tx,
      schema.contacts,
      this.contacts.map((contact) => {
        const last = lastActivity.get(contact.id as string)
        const createdAt = contact.createdAt as Date
        return { ...contact, lastActivityAt: last ?? null, createdAt: last && last < createdAt ? last : createdAt }
      })
    )
    await insertMany(tx, schema.contactIdentities, this.identities)
    await insertMany(tx, schema.contactNotes, this.contactNotes)
    await insertMany(tx, schema.conversations, conversations)
    await insertMany(
      tx,
      schema.messages,
      this.conversations.flatMap((conversation) =>
        conversation.messages.map((message) => ({
          id: message.id,
          workspaceId,
          conversationId: conversation.id,
          type: message.type,
          senderType: message.senderType,
          senderId: message.senderId,
          body: message.body,
          attributes: message.attributes,
          externalId: message.externalId,
          status: message.status,
          createdAt: message.at,
          updatedAt: message.at,
        }))
      )
    )
    await insertMany(
      tx,
      schema.conversationLabels,
      this.conversations.flatMap((conversation) => [...new Set(conversation.labels)].map((label) => ({ conversationId: conversation.id, labelId: this.labelIds[label] })))
    )
    await insertMany(tx, schema.mentions, this.mentions)
    await insertMany(
      tx,
      schema.reportEvents,
      this.conversations.flatMap((conversation) => this.reportEvents(conversation))
    )
    await insertMany(
      tx,
      schema.csatResponses,
      this.conversations.flatMap((conversation) => {
        const survey = conversation.messages.find((message) => "csat" in message.attributes)
        if (!conversation.csat || !survey) return []
        const at = addMinutes(survey.at, this.random.int(1, 90))
        return [
          {
            workspaceId,
            conversationId: conversation.id,
            contactId: conversation.contactId,
            assigneeId: conversation.assignee ? this.agentIds[conversation.assignee] : null,
            inboxId: this.inboxIds[conversation.inbox],
            rating: conversation.csat.rating,
            comment: conversation.csat.comment,
            createdAt: at < this.now ? at : this.now,
            updatedAt: at < this.now ? at : this.now,
          },
        ]
      })
    )

    await tx.insert(schema.automationRules).values(
      keysOf(RULES).map((key) => {
        const rule = RULES[key]
        return {
          id: this.ruleIds[key],
          workspaceId,
          name: rule.name,
          description: rule.description,
          event: rule.event,
          conditions: rule.conditions.map((condition) => ({ ...condition, values: condition.values.map((value) => this.resolve(value)) })),
          actions: rule.actions.map((action) => ({ type: action.type, params: action.params.map((value) => this.resolve(value)) })),
          enabled: rule.enabled,
          runCount: rule.runCount,
          lastRunAt: rule.lastRun === null ? null : ago(rule.lastRun * 1440 + 47),
          createdAt: ago(250 * 1440),
        }
      })
    )
    await tx.insert(schema.macros).values(
      MACROS.map((macro) => ({
        workspaceId,
        name: macro.name,
        visibility: macro.owner ? ("personal" as const) : ("shared" as const),
        ownerId: macro.owner ? this.agentIds[macro.owner] : null,
        createdById: this.agentIds[macro.owner ?? "wanjiru"],
        actions: macro.actions.map((action) => ({ type: action.type, params: action.params.map((value) => this.resolve(value)) })),
        runCount: macro.runCount,
        lastRunAt: macro.lastRun === null ? null : ago(macro.lastRun * 1440 + 130),
        createdAt: ago(200 * 1440),
      }))
    )
    await tx.insert(schema.savedViews).values(
      (["wanjiru", "baraka"] as const).flatMap((owner) =>
        FOLDERS[owner].map((folder, position) => ({
          workspaceId,
          userId: this.agentIds[owner],
          name: folder.name,
          filters: Object.fromEntries(Object.entries(folder.filters).map(([key, value]) => [key, this.resolve(value)])),
          position,
          createdAt: ago(90 * 1440),
        }))
      )
    )

    const categoryIds = Object.fromEntries(KB_CATEGORIES.map((category) => [category.key, uuid()]))
    await tx.insert(schema.kbCategories).values(
      KB_CATEGORIES.map((category, position) => ({
        id: categoryIds[category.key],
        workspaceId,
        name: category.name,
        slug: category.slug,
        description: category.description,
        position,
        createdAt: ago(160 * 1440),
      }))
    )
    await tx.insert(schema.kbArticles).values(
      KB_ARTICLES.map((article) => {
        const publishedAt = article.published === null ? null : ago(article.published * 1440 + 300)
        return {
          workspaceId,
          categoryId: categoryIds[article.category],
          title: article.title,
          slug: article.slug,
          body: article.body,
          status: publishedAt ? ("published" as const) : ("draft" as const),
          authorId: this.agentIds[article.category === "brewing" ? "baraka" : article.category === "wholesale" ? "achieng" : "wanjiru"],
          views: article.views,
          helpfulYes: article.yes,
          helpfulNo: article.no,
          position: KB_ARTICLES.filter((other) => other.category === article.category).indexOf(article),
          publishedAt,
          createdAt: publishedAt ? addMinutes(publishedAt, -2 * 1440) : ago(3 * 1440),
          updatedAt: publishedAt ?? ago(3 * 1440),
        }
      })
    )

    const loginUsers = new Set<AgentKey>(keysOf(TEAMMATES).filter((key) => TEAMMATES[key].login))
    await insertMany(
      tx,
      schema.notifications,
      this.notifications
        .filter((notification) => loginUsers.has(notification.user) && notification.actor !== notification.user)
        .map((notification) => ({
          workspaceId,
          userId: this.agentIds[notification.user],
          type: notification.type,
          conversationId: notification.conversation.id,
          actorUserId: notification.actor ? this.agentIds[notification.actor] : null,
          title: notification.title(notification.conversation.number),
          body: notification.body,
          readAt: this.readAt(notification),
          createdAt: notification.at,
        }))
    )
  }
}

/** Demo people keep their user rows between resets; everything else about them is put back. */
async function upsertTeammates(tx: Tx, passwordHash: string, now: Date) {
  const ids = {} as Record<AgentKey, string>
  for (const key of keysOf(TEAMMATES)) {
    const mate = TEAMMATES[key]
    const values = {
      name: mate.name,
      jobTitle: mate.jobTitle,
      phone: "",
      avatarFileId: null,
      passwordHash: mate.login ? passwordHash : DUMMY_PASSWORD_HASH,
      failedLogins: 0,
      lockedUntil: null,
    }
    const [existing] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(sql`lower(${schema.users.email}) = ${mate.email}`)
      .limit(1)
    if (existing) {
      await tx.update(schema.users).set(values).where(eq(schema.users.id, existing.id))
      ids[key] = existing.id
    } else {
      const [created] = await tx
        .insert(schema.users)
        .values({ email: mate.email, ...values, createdAt: new Date(now.getTime() - JOINED_DAYS[key] * 86_400_000) })
        .returning({ id: schema.users.id })
      ids[key] = created.id
    }
  }
  // Demo people only ever belong to the demo workspace.
  const userIds = Object.values(ids)
  await tx.delete(schema.memberships).where(inArray(schema.memberships.userId, userIds))
  await tx.delete(schema.sessions).where(inArray(schema.sessions.userId, userIds))
  return ids
}

/** "demo", unless a regular workspace took it before the name was reserved. */
async function freeSlug(tx: Tx) {
  const [taken] = await tx.select({ id: schema.workspaces.id }).from(schema.workspaces).where(eq(schema.workspaces.slug, "demo")).limit(1)
  return taken ? `demo-${randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, "")}` : "demo"
}
