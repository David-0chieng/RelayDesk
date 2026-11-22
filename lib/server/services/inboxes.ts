import "server-only"

import { and, eq } from "drizzle-orm"

import { DEFAULT_WIDGET_CONFIG, type Channel, type WidgetConfig } from "@/lib/shared/types"

import { badRequest, notFound } from "../api"
import { decryptJson, encryptJson, randomToken } from "../crypto"
import { db, schema, type Tx } from "../db"
import { appUrl } from "../env"
import { publishNow } from "../realtime/publish"

/** 24 url-safe characters: used in the widget snippet and webhook URLs, so it must be unguessable. */
export const newPublicToken = () => randomToken(18)

type InboxRow = typeof schema.inboxes.$inferSelect

/** Adds an inbox and gives the chosen people (default: everyone in the workspace) access to it. */
export async function createInbox(
  tx: Tx,
  input: {
    workspaceId: string
    name: string
    channel: Channel
    config?: Record<string, unknown>
    secrets?: Record<string, unknown> | null
    memberIds?: string[]
    teamId?: string | null
    autoAssign?: boolean
  }
) {
  const [inbox] = await tx
    .insert(schema.inboxes)
    .values({
      workspaceId: input.workspaceId,
      name: input.name.trim().slice(0, 80),
      channel: input.channel,
      config: input.config ?? (input.channel === "widget" ? { ...DEFAULT_WIDGET_CONFIG } : {}),
      secrets: input.secrets ? encryptJson(input.secrets) : "",
      publicToken: newPublicToken(),
      teamId: input.teamId ?? null,
      autoAssign: input.autoAssign ?? true,
    })
    .returning()

  const memberIds =
    input.memberIds ??
    (await tx.select({ userId: schema.memberships.userId }).from(schema.memberships).where(eq(schema.memberships.workspaceId, input.workspaceId))).map(
      (row) => row.userId
    )
  if (memberIds.length) {
    await tx
      .insert(schema.inboxMembers)
      .values(memberIds.map((userId) => ({ inboxId: inbox.id, userId })))
      .onConflictDoNothing()
  }
  return inbox
}

export async function getInbox(workspaceId: string, inboxId: string, tx: Tx = db) {
  if (!/^[0-9a-f-]{36}$/i.test(inboxId)) return null
  const [inbox] = await tx.select().from(schema.inboxes).where(eq(schema.inboxes.id, inboxId)).limit(1)
  return inbox && inbox.workspaceId === workspaceId ? inbox : null
}

/* ───────────── Channel setup ───────────── */

const str = (value: unknown, max = 500) => (typeof value === "string" ? value.trim().slice(0, max) : "")
const num = (value: unknown, fallback: number) => {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 && parsed < 65536 ? parsed : fallback
}
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback)

/** What admins see for an inbox: settings and setup details, never stored passwords or tokens. */
export async function inboxAdminView(inbox: InboxRow) {
  const members = await db.select({ userId: schema.inboxMembers.userId }).from(schema.inboxMembers).where(eq(schema.inboxMembers.inboxId, inbox.id))
  const secrets = decryptJson<Record<string, unknown>>(inbox.secrets, {})
  const base = appUrl()
  const setup: Record<string, string> = {}
  if (inbox.channel === "widget") {
    setup.snippet = `<script src="${base}/widget.js" data-relaydesk="${inbox.publicToken}" defer></script>`
    setup.chatLink = `${base}/widget/${inbox.publicToken}`
    // Admins copy this into their website's server code to sign visitors' ids.
    if (typeof secrets.identityKey === "string" && secrets.identityKey) setup.identityKey = secrets.identityKey
  } else if (inbox.channel === "email") {
    setup.inboundWebhook = `${base}/api/webhooks/email/${inbox.publicToken}`
  } else {
    setup.webhookUrl = `${base}/api/webhooks/meta/${inbox.publicToken}`
    setup.verifyToken = typeof secrets.verifyToken === "string" ? secrets.verifyToken : ""
  }
  return {
    id: inbox.id,
    name: inbox.name,
    channel: inbox.channel,
    enabled: inbox.enabled,
    autoAssign: inbox.autoAssign,
    teamId: inbox.teamId,
    config: inbox.config,
    memberIds: members.map((row) => row.userId),
    hasSecrets: Object.fromEntries(Object.entries(secrets).map(([key, value]) => [key, Boolean(value)])),
    setup,
    lastError: inbox.lastError,
    lastErrorAt: inbox.lastErrorAt?.toISOString() ?? null,
    createdAt: inbox.createdAt.toISOString(),
  }
}

export type InboxAdminView = Awaited<ReturnType<typeof inboxAdminView>>

/** Turns the setup form into stored config and secrets, checking the credentials with the provider. */
async function prepareChannel(channel: Channel, form: Record<string, unknown>, previous?: { config: Record<string, unknown>; secrets: Record<string, unknown> }) {
  const old = previous ?? { config: {}, secrets: {} }
  // A blank password field means "keep the current one".
  const secret = (key: string) => str(form[key], 4000) || str(old.secrets[key], 4000)

  if (channel === "widget") {
    const current = { ...DEFAULT_WIDGET_CONFIG, ...(old.config as Partial<WidgetConfig>) }
    const color = str(form.color, 7) || current.color
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw badRequest("Pick a colour like #f2a428.", { color: "Use a colour like #f2a428." })
    const origins = Array.isArray(form.allowedOrigins)
      ? form.allowedOrigins.map((value) => str(value, 200)).filter(Boolean).slice(0, 20)
      : current.allowedOrigins
    const preChat = (form.preChat ?? {}) as Record<string, unknown>
    const config: WidgetConfig = {
      color: color.toLowerCase(),
      title: str(form.title, 60) || current.title,
      subtitle: str(form.subtitle, 120) || current.subtitle,
      welcome: str(form.welcome, 500) || current.welcome,
      replyTime: (["minutes", "hour", "day"] as const).includes(form.replyTime as "minutes") ? (form.replyTime as WidgetConfig["replyTime"]) : current.replyTime,
      preChat: {
        enabled: bool(preChat.enabled, current.preChat.enabled),
        requireEmail: bool(preChat.requireEmail, current.preChat.requireEmail),
        message: str(preChat.message, 200) || current.preChat.message,
      },
      allowedOrigins: origins,
      position: form.position === "left" ? "left" : form.position === "right" ? "right" : current.position,
      // Identity verification has its own settings (and key); the appearance form leaves them alone.
      identity: { ...DEFAULT_WIDGET_CONFIG.identity, ...current.identity },
    }
    return { config: config as unknown as Record<string, unknown>, secrets: { ...old.secrets } }
  }

  if (channel === "email") {
    const { verifyImap, verifySmtp } = await import("../channels/email")
    const smtpForm = (form.smtp ?? {}) as Record<string, unknown>
    const imapForm = (form.imap ?? {}) as Record<string, unknown>
    const oldSmtp = (old.config.smtp ?? {}) as Record<string, unknown>
    const oldImap = (old.config.imap ?? {}) as Record<string, unknown>
    const emailAddress = str(form.emailAddress, 200).toLowerCase() || str(old.config.emailAddress, 200)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress)) throw badRequest("Enter the support email address.", { emailAddress: "Enter a valid email." })
    const config = {
      emailAddress,
      displayName: str(form.displayName, 80) || str(old.config.displayName, 80),
      smtp: {
        host: str(smtpForm.host, 200) || str(oldSmtp.host, 200),
        port: num(smtpForm.port ?? oldSmtp.port, 587),
        secure: bool(smtpForm.secure, bool(oldSmtp.secure, false)),
        user: str(smtpForm.user, 200) || str(oldSmtp.user, 200) || emailAddress,
      },
      imap: {
        enabled: bool(imapForm.enabled, bool(oldImap.enabled, false)),
        host: str(imapForm.host, 200) || str(oldImap.host, 200),
        port: num(imapForm.port ?? oldImap.port, 993),
        secure: bool(imapForm.secure, bool(oldImap.secure, true)),
        user: str(imapForm.user, 200) || str(oldImap.user, 200) || str(smtpForm.user, 200) || str(oldSmtp.user, 200) || emailAddress,
        mailbox: str(imapForm.mailbox, 100) || str(oldImap.mailbox, 100) || "INBOX",
      },
      signature: typeof form.signature === "string" ? form.signature.slice(0, 2000) : str(old.config.signature, 2000),
    }
    const secrets = { smtpPassword: secret("smtpPassword"), imapPassword: secret("imapPassword") || secret("smtpPassword") }
    if (!config.smtp.host) throw badRequest("Add the SMTP server so replies can be sent.", { "smtp.host": "Required." })
    if (!secrets.smtpPassword) throw badRequest("Add the SMTP password (or app password).", { smtpPassword: "Required." })
    try {
      await verifySmtp(config, secrets.smtpPassword)
    } catch (error) {
      throw badRequest(`Couldn't sign in to the SMTP server: ${error instanceof Error ? error.message : "unknown error"}`, { "smtp.host": "Check the server, port and password." })
    }
    if (config.imap.enabled) {
      if (!config.imap.host) throw badRequest("Add the IMAP server, or turn off fetching mail over IMAP.", { "imap.host": "Required." })
      try {
        await verifyImap(config, secrets.imapPassword)
      } catch (error) {
        throw badRequest(`Couldn't sign in to the IMAP server: ${error instanceof Error ? error.message : "unknown error"}`, { "imap.host": "Check the server, port and password." })
      }
    }
    return { config, secrets }
  }

  const verifyToken = str(old.secrets.verifyToken, 200) || randomToken(18)
  const appSecret = secret("appSecret")
  if (!appSecret) throw badRequest("Add your Meta app secret; it's how we check webhooks really come from Meta.", { appSecret: "Required." })

  if (channel === "whatsapp") {
    const { verifyWhatsApp } = await import("../channels/whatsapp")
    const phoneNumberId = str(form.phoneNumberId, 40) || str(old.config.phoneNumberId, 40)
    const wabaId = str(form.wabaId, 40) || str(old.config.wabaId, 40)
    const accessToken = secret("accessToken")
    if (!/^\d+$/.test(phoneNumberId)) throw badRequest("Enter the phone number ID from WhatsApp Manager.", { phoneNumberId: "Digits only." })
    if (!/^\d+$/.test(wabaId)) throw badRequest("Enter the WhatsApp Business Account ID.", { wabaId: "Digits only." })
    if (!accessToken) throw badRequest("Add a permanent access token (a system user token).", { accessToken: "Required." })
    let info: { display_phone_number?: string; verified_name?: string }
    try {
      info = await verifyWhatsApp(phoneNumberId, accessToken)
    } catch (error) {
      throw badRequest(`Meta didn't accept these details: ${error instanceof Error ? error.message : "unknown error"}`, { accessToken: "Check the token and phone number ID." })
    }
    return {
      config: { phoneNumberId, wabaId, displayPhoneNumber: info.display_phone_number ?? "", verifiedName: info.verified_name ?? "" },
      secrets: { accessToken, appSecret, verifyToken },
    }
  }

  if (channel === "messenger") {
    const { subscribeMessengerPage, verifyMessenger } = await import("../channels/messenger")
    const pageId = str(form.pageId, 40) || str(old.config.pageId, 40)
    const pageAccessToken = secret("pageAccessToken")
    if (!/^\d+$/.test(pageId)) throw badRequest("Enter the Facebook Page ID.", { pageId: "Digits only." })
    if (!pageAccessToken) throw badRequest("Add a Page access token.", { pageAccessToken: "Required." })
    let page: { id: string; name?: string }
    try {
      page = await verifyMessenger(pageId, pageAccessToken)
      await subscribeMessengerPage(pageId, pageAccessToken)
    } catch (error) {
      throw badRequest(`Meta didn't accept these details: ${error instanceof Error ? error.message : "unknown error"}`, { pageAccessToken: "Check the token and Page ID." })
    }
    return {
      config: { pageId, pageName: page.name ?? "", humanAgentTag: bool(form.humanAgentTag, bool(old.config.humanAgentTag, false)) },
      secrets: { pageAccessToken, appSecret, verifyToken },
    }
  }

  const { subscribeInstagramAccount, verifyInstagram } = await import("../channels/instagram")
  const accessToken = secret("accessToken")
  if (!accessToken) throw badRequest("Add an Instagram access token.", { accessToken: "Required." })
  let profile: { user_id?: string; id?: string; username?: string }
  try {
    profile = await verifyInstagram(accessToken)
  } catch (error) {
    throw badRequest(`Instagram didn't accept this token: ${error instanceof Error ? error.message : "unknown error"}`, { accessToken: "Check the token." })
  }
  const igUserId = profile.user_id ?? profile.id ?? ""
  // The same as the account's "Webhook Subscription" switch in the App Dashboard, which stays the fallback.
  if (igUserId) {
    await subscribeInstagramAccount(igUserId, accessToken).catch((error) =>
      console.warn(`[instagram] couldn't subscribe @${profile.username ?? igUserId} to webhooks:`, error instanceof Error ? error.message : error)
    )
  }
  // A newly pasted token is renewed from the next day on (see refreshInstagramToken).
  const newToken = accessToken !== str(old.secrets.accessToken, 4000)
  const now = new Date().toISOString()
  return {
    config: {
      igUserId,
      username: profile.username ?? "",
      humanAgentTag: bool(form.humanAgentTag, bool(old.config.humanAgentTag, false)),
      tokenRefreshedAt: newToken ? null : (old.config.tokenRefreshedAt ?? null),
      tokenCheckedAt: newToken ? now : (old.config.tokenCheckedAt ?? now),
      tokenExpiresAt: newToken ? null : (old.config.tokenExpiresAt ?? null),
    },
    secrets: { accessToken, appSecret, verifyToken },
  }
}

const notifyChanged = (workspaceId: string) => publishNow(workspaceId, [{ audience: "agents", type: "workspace.updated", payload: { section: "inboxes" } }])

export async function createChannelInbox(workspaceId: string, input: { name: string; channel: Channel; form: Record<string, unknown>; memberIds?: string[] }) {
  const name = input.name.trim()
  if (!name) throw badRequest("Give the inbox a name.", { name: "Required." })
  const prepared = await prepareChannel(input.channel, input.form)
  const inbox = await db.transaction((tx) =>
    createInbox(tx, { workspaceId, name, channel: input.channel, config: prepared.config, secrets: prepared.secrets, memberIds: input.memberIds })
  )
  await notifyChanged(workspaceId)
  return inbox
}

export async function updateInbox(
  workspaceId: string,
  inboxId: string,
  input: { name?: string; enabled?: boolean; autoAssign?: boolean; teamId?: string | null; memberIds?: string[]; form?: Record<string, unknown> }
) {
  const inbox = await getInbox(workspaceId, inboxId)
  if (!inbox) throw notFound("That inbox")
  const changes: Partial<typeof schema.inboxes.$inferInsert> = {}
  if (input.name !== undefined) {
    if (!input.name.trim()) throw badRequest("Give the inbox a name.", { name: "Required." })
    changes.name = input.name.trim().slice(0, 80)
  }
  if (input.enabled !== undefined) changes.enabled = input.enabled
  if (input.autoAssign !== undefined) changes.autoAssign = input.autoAssign
  if (input.teamId !== undefined) {
    if (input.teamId) {
      const [team] = await db.select({ id: schema.teams.id }).from(schema.teams).where(and(eq(schema.teams.id, input.teamId), eq(schema.teams.workspaceId, workspaceId)))
      if (!team) throw badRequest("That team doesn't exist.")
    }
    changes.teamId = input.teamId
  }
  if (input.form) {
    const prepared = await prepareChannel(inbox.channel, input.form, { config: inbox.config, secrets: decryptJson<Record<string, unknown>>(inbox.secrets, {}) })
    changes.config = prepared.config
    changes.secrets = Object.keys(prepared.secrets).length ? encryptJson(prepared.secrets) : ""
    changes.lastError = null
    changes.lastErrorAt = null
  }
  await db.transaction(async (tx) => {
    if (Object.keys(changes).length) await tx.update(schema.inboxes).set(changes).where(eq(schema.inboxes.id, inbox.id))
    if (input.memberIds) {
      const valid = (await tx.select({ userId: schema.memberships.userId }).from(schema.memberships).where(eq(schema.memberships.workspaceId, workspaceId))).map(
        (row) => row.userId
      )
      const wanted = [...new Set(input.memberIds)].filter((id) => valid.includes(id))
      await tx.delete(schema.inboxMembers).where(eq(schema.inboxMembers.inboxId, inbox.id))
      if (wanted.length) await tx.insert(schema.inboxMembers).values(wanted.map((userId) => ({ inboxId: inbox.id, userId })))
    }
  })
  await notifyChanged(workspaceId)
}

/**
 * Identity verification for a website chat: on/off, "only signed-in visitors can chat", and the
 * key the website signs visitors' ids with. A key is made the first time it's turned on; a new
 * one ends every verified session signed with the old.
 */
export async function updateWidgetIdentity(workspaceId: string, inboxId: string, input: { enabled?: boolean; required?: boolean; regenerateKey?: boolean }) {
  const inbox = await getInbox(workspaceId, inboxId)
  if (!inbox) throw notFound("That inbox")
  if (inbox.channel !== "widget") throw badRequest("Identity verification is for website chat inboxes.")
  const stored = inbox.config as Partial<WidgetConfig>
  const identity = { ...DEFAULT_WIDGET_CONFIG.identity, ...stored.identity }
  if (input.enabled !== undefined) identity.enabled = input.enabled
  if (input.required !== undefined) identity.required = input.required
  const secrets = decryptJson<Record<string, unknown>>(inbox.secrets, {})
  if (input.regenerateKey || (identity.enabled && !secrets.identityKey)) secrets.identityKey = randomToken(32)
  const [updated] = await db
    .update(schema.inboxes)
    .set({ config: { ...inbox.config, identity }, secrets: encryptJson(secrets) })
    .where(eq(schema.inboxes.id, inbox.id))
    .returning()
  await notifyChanged(workspaceId)
  return inboxAdminView(updated)
}

/** Deletes the inbox and every conversation in it. */
export async function deleteInbox(workspaceId: string, inboxId: string) {
  const inbox = await getInbox(workspaceId, inboxId)
  if (!inbox) throw notFound("That inbox")
  await db.delete(schema.inboxes).where(eq(schema.inboxes.id, inbox.id))
  await notifyChanged(workspaceId)
}

/**
 * The inbox behind a public webhook URL, if it's one of the given channels. The demo's inboxes
 * aren't connected to Meta or a mail service, so nothing can be delivered into them this way.
 */
export async function inboxByPublicToken(token: string, channels: Channel[]) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const [row] = await db
    .select({ inbox: schema.inboxes, demo: schema.workspaces.demo })
    .from(schema.inboxes)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.inboxes.workspaceId))
    .where(eq(schema.inboxes.publicToken, token))
    .limit(1)
  return row && !row.demo && channels.includes(row.inbox.channel) ? row.inbox : null
}

/** Remembers the last problem talking to a channel, so admins see it in Settings → Inboxes. */
export async function recordInboxError(inboxId: string, message: string | null) {
  await db
    .update(schema.inboxes)
    .set({ lastError: message ? message.slice(0, 500) : null, lastErrorAt: message ? new Date() : null })
    .where(eq(schema.inboxes.id, inboxId))
}
