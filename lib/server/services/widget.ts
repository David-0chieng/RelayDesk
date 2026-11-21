import "server-only"

import { and, desc, eq, inArray, sql } from "drizzle-orm"

import { isOpenAt, nextOpening } from "@/lib/shared/business-hours"
import type { WidgetMessageDTO } from "@/lib/shared/dto"
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@/lib/shared/types"

import { HttpError } from "../api"
import { decryptJson, hmacHex, readSignedValue, safeEqual, sha256, signValue } from "../crypto"
import { db, schema } from "../db"
import { demoEnabled } from "../demo/accounts"
import { systemMailConfigured } from "../mail"
import { latestEventId } from "../realtime/publish"
import { foldContact } from "./contacts"
import { isOnline, loadMembers, loadWorkspace } from "./context"
import { avatarUrl, widgetMessageDTO } from "./serialize"

export type InboxRow = typeof schema.inboxes.$inferSelect

export async function widgetInbox(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const [row] = await db
    .select({ inbox: schema.inboxes, demo: schema.workspaces.demo })
    .from(schema.inboxes)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.inboxes.workspaceId))
    .where(and(eq(schema.inboxes.publicToken, token), eq(schema.inboxes.channel, "widget")))
    .limit(1)
  // The demo's chat closes along with the rest of the demo (DEMO_ACCOUNTS=off).
  if (!row || (row.demo && !demoEnabled())) return null
  return row.inbox
}

export function widgetConfig(inbox: Pick<InboxRow, "config">): WidgetConfig {
  const stored = inbox.config as Partial<WidgetConfig>
  return {
    ...DEFAULT_WIDGET_CONFIG,
    ...stored,
    preChat: { ...DEFAULT_WIDGET_CONFIG.preChat, ...stored.preChat },
    allowedOrigins: stored.allowedOrigins ?? [],
    identity: { ...DEFAULT_WIDGET_CONFIG.identity, ...stored.identity },
  }
}

/**
 * Whether the widget may run on a website. An empty list allows every site; entries can be
 * full origins ("https://shop.example.com") or wildcard subdomains ("*.example.com").
 */
export function originAllowed(origin: string, allowed: string[]) {
  if (!allowed.length) return true
  let host: string
  let normalized: string
  try {
    const url = new URL(origin)
    host = url.hostname.toLowerCase()
    normalized = url.origin.toLowerCase()
  } catch {
    return false
  }
  return allowed.some((entry) => {
    const rule = entry.trim().toLowerCase().replace(/\/+$/, "")
    if (!rule) return false
    if (rule.startsWith("*.")) return host.endsWith(rule.slice(1)) || host === rule.slice(2)
    if (rule.includes("://")) return rule === normalized
    return rule === host
  })
}

/*
 * Visitors are anonymous until they write; their id lives in a signed token, not a cookie.
 * Signed-in visitors whose website vouched for them (identity verification) are keyed by the
 * website's own user id instead, as "user:<id>", so their chats follow them between devices.
 */

const VERIFIED_PREFIX = "user:"
const VERIFIED_TOKEN_DAYS = 7

export const isVerifiedSource = (sourceId: string | null | undefined) => Boolean(sourceId?.startsWith(VERIFIED_PREFIX))

export interface Visitor {
  /** The contact identity's source id: a random id, or "user:<id>" when verified. */
  visitorId: string
  verified: boolean
  /** The website's id for a verified visitor. */
  identifier: string | null
  /** Opened from a link we emailed them, rather than vouched for by the website just now. */
  viaLink?: boolean
}

export function newVisitorToken(inboxId: string) {
  const visitorId = crypto.randomUUID()
  return { visitorId, token: signValue("visitor", `${inboxId}:${visitorId}`) }
}

function identityKey(inbox: Pick<InboxRow, "secrets">) {
  const secrets = decryptJson<Record<string, unknown>>(inbox.secrets, {})
  return typeof secrets.identityKey === "string" && secrets.identityKey ? secrets.identityKey : null
}

/** Changes whenever the key is regenerated, which ends every verified session made with the old one. */
const keyFingerprint = (key: string) => sha256(key).slice(0, 16)

/** The website's server proved who is signed in: HMAC-SHA256 of their id, keyed with this inbox's identity key. */
export function verifyVisitorHash(inbox: Pick<InboxRow, "secrets" | "config">, id: string, hash: string) {
  const key = identityKey(inbox)
  if (!key || !widgetConfig(inbox).identity.enabled || !/^[0-9a-f]{64}$/i.test(hash)) return false
  return safeEqual(hash.toLowerCase(), hmacHex(key, id))
}

export function newVerifiedToken(inbox: Pick<InboxRow, "id" | "secrets">, identifier: string) {
  const key = identityKey(inbox)
  if (!key) throw new Error("Identity verification isn't set up for this inbox")
  const expires = Math.floor(Date.now() / 1000) + VERIFIED_TOKEN_DAYS * 86_400
  return signValue("visitor-verified", JSON.stringify({ i: inbox.id, u: identifier, k: keyFingerprint(key), e: expires }))
}

/**
 * For the "continue the conversation" email to a signed-in customer: opens their chat on the chat
 * page, where no website is around to vouch for them. Null when verification is off or keyless.
 */
export function newVerifiedLinkToken(inbox: Pick<InboxRow, "id" | "secrets" | "config">, identifier: string) {
  const key = identityKey(inbox)
  if (!key || !widgetConfig(inbox).identity.enabled) return null
  const expires = Math.floor(Date.now() / 1000) + VERIFIED_TOKEN_DAYS * 86_400
  return signValue("visitor-link", JSON.stringify({ i: inbox.id, u: identifier, k: keyFingerprint(key), e: expires }))
}

export function visitorFromToken(inbox: Pick<InboxRow, "id" | "secrets" | "config">, token: string | null | undefined): Visitor | null {
  const plain = readSignedValue("visitor", token)
  if (plain) {
    const split = plain.indexOf(":")
    const visitorId = plain.slice(split + 1)
    if (split < 0 || plain.slice(0, split) !== inbox.id || !visitorId || visitorId.startsWith(VERIFIED_PREFIX)) return null
    return { visitorId, verified: false, identifier: null }
  }
  const fromWebsite = readSignedValue("visitor-verified", token)
  const fromLink = fromWebsite ? null : readSignedValue("visitor-link", token)
  const signed = fromWebsite ?? fromLink
  if (!signed) return null
  try {
    const data = JSON.parse(signed) as { i?: string; u?: string; k?: string; e?: number }
    const key = identityKey(inbox)
    if (data.i !== inbox.id || !data.u || !key || data.k !== keyFingerprint(key) || !data.e || data.e * 1000 < Date.now()) return null
    if (!widgetConfig(inbox).identity.enabled) return null
    return { visitorId: `${VERIFIED_PREFIX}${data.u}`, verified: true, identifier: data.u, viaLink: Boolean(fromLink) }
  } catch {
    return null
  }
}

/**
 * Someone who chatted anonymously signs in on the website: their chat carries on in the signed-in
 * session. Only a contact that is nothing but this browser's visitor is folded in; one an agent
 * already linked to another customer is left alone. Returns whether anything moved.
 */
export async function adoptAnonymousVisitor(inbox: InboxRow, anonymousVisitorId: string, identifier: string, hints: { name?: string; email?: string }) {
  const verifiedSource = `${VERIFIED_PREFIX}${identifier}`
  try {
    return await db.transaction(async (tx) => {
      // Locked, so two sign-ins with the same guest session (two tabs, a retry) run one after the
      // other; the second then finds the guest identity already moved and does nothing.
      const [anonymous] = await tx
        .select({ identity: schema.contactIdentities, contact: schema.contacts })
        .from(schema.contactIdentities)
        .innerJoin(schema.contacts, eq(schema.contacts.id, schema.contactIdentities.contactId))
        .where(and(eq(schema.contactIdentities.inboxId, inbox.id), eq(schema.contactIdentities.sourceId, anonymousVisitorId)))
        .limit(1)
        .for("update", { of: schema.contactIdentities })
      if (!anonymous) return false
      const [{ identities }] = await tx
        .select({ identities: sql<number>`count(*)::int` })
        .from(schema.contactIdentities)
        .where(eq(schema.contactIdentities.contactId, anonymous.contact.id))
      if (identities > 1 || anonymous.contact.identifier) return false

      const [verified] = await tx
        .select()
        .from(schema.contactIdentities)
        .where(and(eq(schema.contactIdentities.inboxId, inbox.id), eq(schema.contactIdentities.sourceId, verifiedSource)))
        .limit(1)
      if (verified) {
        if (verified.id === anonymous.identity.id) return false
        // They've chatted signed in before, maybe on another device: continue there.
        const [owner] = await tx.select().from(schema.contacts).where(eq(schema.contacts.id, verified.contactId))
        if (owner.id !== anonymous.contact.id) await foldContact(tx, inbox.workspaceId, owner, anonymous.contact)
        await tx.update(schema.conversations).set({ contactIdentityId: verified.id }).where(eq(schema.conversations.contactIdentityId, anonymous.identity.id))
        await tx.delete(schema.contactIdentities).where(eq(schema.contactIdentities.id, anonymous.identity.id))
        return true
      }
      const [owner] = await tx
        .select()
        .from(schema.contacts)
        .where(and(eq(schema.contacts.workspaceId, inbox.workspaceId), eq(schema.contacts.identifier, identifier)))
        .limit(1)
      if (owner && owner.id !== anonymous.contact.id) await foldContact(tx, inbox.workspaceId, owner, anonymous.contact)
      else if (!owner) {
        await tx
          .update(schema.contacts)
          .set({
            identifier,
            name: anonymous.contact.name || hints.name?.slice(0, 120) || "",
            email: anonymous.contact.email ?? hints.email?.toLowerCase() ?? null,
          })
          .where(eq(schema.contacts.id, anonymous.contact.id))
      }
      await tx.update(schema.contactIdentities).set({ sourceId: verifiedSource }).where(eq(schema.contactIdentities.id, anonymous.identity.id))
      return true
    })
  } catch (error) {
    // A second tab signing in at the same moment got there first; nothing is lost.
    if ((error as { code?: string; cause?: { code?: string } })?.code === "23505" || (error as { cause?: { code?: string } })?.cause?.code === "23505") return false
    throw error
  }
}

/** With "only signed-in visitors can chat" on, anonymous visitors can read but not write. */
export function assertVisitorMayWrite(inbox: Pick<InboxRow, "config">, visitor: Visitor) {
  const { identity } = widgetConfig(inbox)
  if (identity.enabled && identity.required && !visitor.verified) throw new HttpError(403, "Sign in to chat with us.")
}

/** Who is around to answer, shown in the widget header. */
export async function widgetAvailability(inbox: InboxRow) {
  const workspace = await loadWorkspace(inbox.workspaceId)
  const members = await loadMembers(inbox.workspaceId)
  const memberRows = await db.select({ userId: schema.inboxMembers.userId }).from(schema.inboxMembers).where(eq(schema.inboxMembers.inboxId, inbox.id))
  const memberIds = new Set(memberRows.map((row) => row.userId))
  const now = new Date()
  const open = isOpenAt(now, workspace.settings.businessHours, workspace.timezone)
  const team = members.filter((member) => memberIds.has(member.id))
  const onlineAgents = team.filter((member) => isOnline(member, now.getTime()))
  const opensAt = nextOpening(now, workspace.settings.businessHours, workspace.timezone)
  return {
    workspaceName: workspace.name,
    online: open && onlineAgents.length > 0,
    withinHours: open,
    opensAt: opensAt?.toISOString() ?? null,
    timezone: workspace.timezone,
    agents: (onlineAgents.length ? onlineAgents : team)
      .slice(0, 3)
      .map((member) => ({ name: member.name.split(" ")[0], avatarUrl: avatarUrl(member.avatarFileId) })),
    csatQuestion: workspace.settings.csat.question,
    // Unread replies are emailed to visitors who left their address (needs system SMTP).
    emailFollowUp: systemMailConfigured(),
  }
}

/** The visitor's contact (if they've written before), latest conversation and its messages. */
export async function widgetState(inbox: InboxRow, visitorId: string) {
  const [identity] = await db
    .select({ identity: schema.contactIdentities, contact: schema.contacts })
    .from(schema.contactIdentities)
    .innerJoin(schema.contacts, eq(schema.contacts.id, schema.contactIdentities.contactId))
    .where(and(eq(schema.contactIdentities.inboxId, inbox.id), eq(schema.contactIdentities.sourceId, visitorId)))
    .limit(1)
  const lastEventId = await latestEventId(inbox.workspaceId)
  if (!identity) return { contact: null, conversation: null, messages: [] as WidgetMessageDTO[], lastEventId }

  const [conversation] = await db
    .select()
    .from(schema.conversations)
    .where(eq(schema.conversations.contactIdentityId, identity.identity.id))
    .orderBy(desc(schema.conversations.lastMessageAt))
    .limit(1)

  let messages: WidgetMessageDTO[] = []
  if (conversation) {
    const rows = await db
      .select()
      .from(schema.messages)
      .where(and(eq(schema.messages.conversationId, conversation.id), inArray(schema.messages.type, ["incoming", "outgoing"])))
      .orderBy(desc(schema.messages.createdAt))
      .limit(100)
    rows.reverse()
    const files = rows.length
      ? await db.select().from(schema.files).where(inArray(schema.files.messageId, rows.map((row) => row.id)))
      : []
    const members = await loadMembers(inbox.workspaceId)
    const agents = new Map(members.map((member) => [member.id, member]))
    messages = rows
      .map((row) => widgetMessageDTO(row, files.filter((file) => file.messageId === row.id), agents))
      .filter((message): message is WidgetMessageDTO => Boolean(message))
  }

  return {
    contact: { name: identity.contact.name, email: identity.contact.email },
    conversation: conversation ? { id: conversation.id, status: conversation.status } : null,
    messages,
    lastEventId,
  }
}

/**
 * The visitor's channel identity and contact, once they've written. Everything a visitor can see
 * is scoped to this identity, so two browsers never see each other's chats.
 */
export async function visitorIdentity(inboxId: string, visitorId: string) {
  const [identity] = await db
    .select({ identityId: schema.contactIdentities.id, contactId: schema.contactIdentities.contactId })
    .from(schema.contactIdentities)
    .where(and(eq(schema.contactIdentities.inboxId, inboxId), eq(schema.contactIdentities.sourceId, visitorId)))
    .limit(1)
  return identity ?? null
}

/** The visitor's most recent conversation in this inbox. */
export async function latestVisitorConversation(identityId: string) {
  const [conversation] = await db
    .select({ id: schema.conversations.id, status: schema.conversations.status })
    .from(schema.conversations)
    .where(eq(schema.conversations.contactIdentityId, identityId))
    .orderBy(desc(schema.conversations.lastMessageAt))
    .limit(1)
  return conversation ?? null
}

/** Page context we keep with a new widget conversation, so agents know where the visitor was. */
export function pageMeta(input: { url?: string; title?: string; referrer?: string }, userAgent: string | null) {
  const meta: Record<string, string> = {}
  try {
    if (input.url) meta.pageUrl = new URL(input.url).toString().slice(0, 500)
  } catch {}
  if (input.title) meta.pageTitle = input.title.slice(0, 200)
  try {
    if (input.referrer) meta.referrer = new URL(input.referrer).toString().slice(0, 500)
  } catch {}
  if (userAgent) meta.browser = describeBrowser(userAgent)
  return meta
}

function describeBrowser(userAgent: string) {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Browser"
  const os = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad/.test(userAgent)
      ? "iOS"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : ""
  return os ? `${browser} on ${os}` : browser
}

export { avatarUrl }
