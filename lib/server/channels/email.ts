import "server-only"

import EmailReplyParser from "email-reply-parser"
import { ImapFlow } from "imapflow"
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser"
import { createTransport } from "nodemailer"
import sanitizeHtml from "sanitize-html"
import { and, desc, eq, inArray, sql } from "drizzle-orm"

import { db, schema } from "../db"
import { connectTarget } from "../net"
import { ingestIncoming, plainMentions } from "../services/conversations"
import { readFileBuffer } from "../storage"
import { DeliveryError, inboxSecrets, type InboxRow, type OutgoingContext } from "./dispatch"

export interface EmailConfig {
  emailAddress: string
  displayName: string
  smtp: { host: string; port: number; secure: boolean; user: string }
  imap: { enabled: boolean; host: string; port: number; secure: boolean; user: string; mailbox: string }
  signature: string
}

export interface EmailSecrets {
  smtpPassword: string
  imapPassword: string
}

export const emailConfig = (inbox: Pick<InboxRow, "config">) => inbox.config as unknown as EmailConfig

const domainOf = (address: string) => address.split("@")[1]?.toLowerCase() || "relaydesk.local"
const bracket = (id: string) => (id.startsWith("<") ? id : `<${id}>`)

/* ─────────────────────────────── Sending ─────────────────────────────── */

/** A mail server an admin typed in. In production, its checked public address (see lib/server/net.ts). */
async function mailServer(host: string) {
  try {
    return await connectTarget(host)
  } catch (error) {
    throw new DeliveryError(error instanceof Error ? error.message : "RelayDesk can't connect to that mail server.")
  }
}

async function smtpTransport(config: EmailConfig, secrets: Partial<EmailSecrets>) {
  if (!config.smtp?.host || !config.smtp.user || !secrets.smtpPassword) {
    throw new DeliveryError("This email inbox has no outgoing (SMTP) server set up. Add it in Settings → Inboxes.")
  }
  const server = await mailServer(config.smtp.host)
  return createTransport({
    host: server.host,
    servername: server.servername,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.smtp.user, pass: secrets.smtpPassword },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  })
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)
const textToHtml = (text: string) =>
  escapeHtml(text)
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="margin:0 0 12px">${paragraph.replace(/\n/g, "<br>")}</p>`)
    .join("")

export async function sendEmailReply(context: OutgoingContext) {
  const { inbox, conversation, message, contact, files } = context
  const config = emailConfig(inbox)
  const secrets = inboxSecrets<EmailSecrets>(inbox)
  const to = contact.email ?? context.sourceId
  if (!to) throw new DeliveryError("This customer has no email address.")

  // Thread onto the customer's latest email so their mail app keeps one conversation.
  const [lastIncoming] = await db
    .select({ externalId: schema.messages.externalId, attributes: schema.messages.attributes })
    .from(schema.messages)
    .where(and(eq(schema.messages.conversationId, conversation.id), eq(schema.messages.type, "incoming"), sql`${schema.messages.externalId} is not null`))
    .orderBy(desc(schema.messages.createdAt))
    .limit(1)
  const domain = domainOf(config.emailAddress)
  const messageId = `<conversation/${conversation.id}/messages/${message.id}@${domain}>`
  const previousReferences = ((lastIncoming?.attributes.email as { references?: string[] } | undefined)?.references ?? []).map(bracket)
  const inReplyTo = lastIncoming?.externalId ? bracket(lastIncoming.externalId) : `<conversation/${conversation.id}@${domain}>`
  const references = [...new Set([...previousReferences, inReplyTo])].slice(-20)

  const baseSubject = conversation.subject || `Your conversation with ${config.displayName || inbox.name}`
  const subject = /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`
  const text = plainMentions(message.body) + (config.signature ? `\n\n${config.signature}` : "")
  const attachments = []
  for (const file of files) {
    const content = await readFileBuffer(file)
    if (content) attachments.push({ filename: file.fileName, content, contentType: file.contentType })
  }
  const cc = ((conversation.meta.email as { cc?: string[] } | undefined)?.cc ?? []).filter((address) => address !== config.emailAddress)

  const transport = await smtpTransport(config, secrets)
  try {
    await transport.sendMail({
      from: { name: config.displayName || inbox.name, address: config.emailAddress },
      to,
      cc: cc.length ? cc : undefined,
      subject,
      text,
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1c2333">${textToHtml(text)}</div>`,
      messageId,
      inReplyTo,
      references,
      attachments,
      headers: { "X-RelayDesk-Conversation": String(conversation.number) },
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new DeliveryError(`The mail server refused the message: ${reason}`)
  } finally {
    transport.close()
  }
  return { externalId: messageId }
}

/** Checks SMTP credentials without sending anything (used by the inbox setup form). */
export async function verifySmtp(config: EmailConfig, password: string) {
  const transport = await smtpTransport(config, { smtpPassword: password })
  try {
    await transport.verify()
  } finally {
    transport.close()
  }
}

/* ─────────────────────────────── Receiving ─────────────────────────────── */

const SAFE_HTML: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "div", "span", "b", "strong", "i", "em", "u", "s", "a", "ul", "ol", "li", "blockquote",
    "h1", "h2", "h3", "h4", "h5", "h6", "pre", "code", "table", "thead", "tbody", "tr", "td", "th", "hr", "img", "font", "center", "small", "sub", "sup",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    img: ["src", "alt", "width", "height"],
    td: ["colspan", "rowspan", "align"],
    th: ["colspan", "rowspan", "align"],
    "*": ["style"],
  },
  allowedSchemes: ["https", "http", "mailto", "tel"],
  allowedSchemesByTag: { img: ["https", "data"] },
  allowedStyles: {
    "*": {
      color: [/^#[0-9a-f]{3,8}$/i, /^rgb/],
      "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgb/],
      "text-align": [/^(left|right|center|justify)$/],
      "font-weight": [/^\w+$/],
      "font-style": [/^\w+$/],
      "text-decoration": [/^[\w\s-]+$/],
    },
  },
  transformTags: { a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }) },
}

const addresses = (field: AddressObject | AddressObject[] | undefined) =>
  (Array.isArray(field) ? field : field ? [field] : []).flatMap((group) => group.value).filter((entry) => entry.address)

/** Out-of-office replies, bounces and bulk mail would otherwise start loops or bury real messages. */
function isAutomatic(mail: ParsedMail, from: string) {
  const header = (name: string) => String(mail.headers.get(name) ?? "").toLowerCase()
  const autoSubmitted = header("auto-submitted")
  if (autoSubmitted && autoSubmitted !== "no") return true
  if (mail.headers.has("x-autoreply") || mail.headers.has("x-autorespond") || mail.headers.has("x-auto-response-suppress")) {
    if (header("x-auto-response-suppress").includes("all") || mail.headers.has("x-autoreply") || mail.headers.has("x-autorespond")) return true
  }
  if (["auto_reply", "bulk", "junk"].includes(header("precedence"))) return true
  return /^(mailer-daemon|postmaster|no-?reply)@/i.test(from)
}

/** Our outgoing Message-IDs embed the conversation id, so replies find their way back. */
async function threadConversationId(workspaceId: string, mail: ParsedMail, recipients: string[]) {
  const candidates = [mail.inReplyTo, ...(Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : [])]
    .filter((value): value is string => Boolean(value))
    .map(bracket)
  for (const id of candidates) {
    const match = id.match(/<conversation\/([0-9a-f-]{36})(?:\/messages\/[0-9a-f-]{36})?@/i)
    if (match) return match[1]
  }
  for (const recipient of recipients) {
    const match = recipient.match(/\+([0-9a-f-]{36})@/i)
    if (match) return match[1]
  }
  if (candidates.length) {
    const [found] = await db
      .select({ conversationId: schema.messages.conversationId })
      .from(schema.messages)
      .where(and(eq(schema.messages.workspaceId, workspaceId), inArray(schema.messages.externalId, candidates)))
      .orderBy(desc(schema.messages.createdAt))
      .limit(1)
    if (found) return found.conversationId
  }
  return null
}

const stripTags = (html: string) =>
  sanitizeHtml(html.replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)[^>]*>/gi, "\n"), { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

export type IngestEmailResult = { status: "ingested" | "duplicate"; conversationId: string } | { status: "ignored"; reason: string }

/** Turns one raw RFC 5322 message into a conversation message. */
export async function ingestEmail(inbox: InboxRow, raw: Buffer | string): Promise<IngestEmailResult> {
  const config = emailConfig(inbox)
  const mail = await simpleParser(raw, { skipImageLinks: true, skipTextLinks: true })
  const sender = addresses(mail.from)[0]
  if (!sender?.address) return { status: "ignored", reason: "No sender address" }
  const from = sender.address.toLowerCase()
  if (from === config.emailAddress?.toLowerCase()) return { status: "ignored", reason: "Sent by this inbox" }
  if (isAutomatic(mail, from)) return { status: "ignored", reason: "Automatic reply or bounce" }

  const recipients = [...addresses(mail.to), ...addresses(mail.cc)].map((entry) => entry.address!.toLowerCase())
  const conversationId = await threadConversationId(inbox.workspaceId, mail, recipients)

  const fullText = (mail.text ?? (mail.html ? stripTags(mail.html) : "")).replace(/\r\n/g, "\n").trim()
  let visible = fullText
  try {
    visible = new EmailReplyParser().read(fullText).getVisibleText().trim() || fullText
  } catch {}
  const html = mail.html ? sanitizeHtml(mail.html, SAFE_HTML) : null
  const references = (Array.isArray(mail.references) ? mail.references : mail.references ? [mail.references] : []).map(bracket)
  const cc = addresses(mail.cc)
    .map((entry) => entry.address!.toLowerCase())
    .filter((address) => address !== config.emailAddress?.toLowerCase())

  const result = await ingestIncoming({
    workspaceId: inbox.workspaceId,
    inbox,
    sourceId: from,
    contact: { name: sender.name || null, email: from },
    body: visible.slice(0, 50_000),
    html: html && html.length < 400_000 ? html : null,
    attributes: {
      email: {
        subject: mail.subject ?? "",
        from: `${sender.name ? `${sender.name} ` : ""}<${from}>`,
        to: addresses(mail.to).map((entry) => entry.address),
        cc,
        messageId: mail.messageId ?? null,
        inReplyTo: mail.inReplyTo ?? null,
        references,
        hasQuotedText: visible.length < fullText.length,
      },
    },
    externalId: mail.messageId ? bracket(mail.messageId) : null,
    attachments: (mail.attachments ?? [])
      .filter((attachment) => attachment.content?.length)
      .map((attachment) => ({
        data: attachment.content,
        fileName: attachment.filename ?? `attachment.${attachment.contentType.split("/")[1] ?? "bin"}`,
        contentType: attachment.contentType,
      })),
    conversationId,
    mode: conversationId ? "thread" : "new",
    subject: (mail.subject ?? "").replace(/^\s*((re|fwd?|aw|sv|antw)\s*:\s*)+/i, "").trim() || "(no subject)",
    meta: cc.length ? { email: { cc } } : {},
    at: mail.date && mail.date.getTime() <= Date.now() + 60_000 ? mail.date : undefined,
  })
  return { status: result.duplicate ? "duplicate" : "ingested", conversationId: result.conversationId }
}

/** Fetches new mail over IMAP. Only mail that arrives after the inbox is connected is imported. */
export async function syncImapInbox(inbox: InboxRow) {
  const config = emailConfig(inbox)
  const secrets = inboxSecrets<EmailSecrets>(inbox)
  if (!config.imap?.enabled || !config.imap.host || !secrets.imapPassword) return { fetched: 0 }

  const server = await mailServer(config.imap.host)
  const client = new ImapFlow({
    host: server.host,
    servername: server.servername,
    port: config.imap.port,
    secure: config.imap.secure,
    auth: { user: config.imap.user || config.smtp.user, pass: secrets.imapPassword },
    logger: false,
    socketTimeout: 60_000,
  })
  const state = inbox.syncState as { uidValidity?: string; lastUid?: number }
  let fetched = 0
  await client.connect()
  try {
    const lock = await client.getMailboxLock(config.imap.mailbox || "INBOX")
    try {
      const mailbox = client.mailbox
      if (!mailbox) throw new Error("Mailbox not open")
      const uidValidity = String(mailbox.uidValidity)
      let lastUid = state.uidValidity === uidValidity ? (state.lastUid ?? 0) : Number(mailbox.uidNext) - 1
      if (state.uidValidity === uidValidity && Number(mailbox.uidNext) - 1 > lastUid) {
        for await (const message of client.fetch(`${lastUid + 1}:*`, { uid: true, source: true }, { uid: true })) {
          if (!message.uid || message.uid <= lastUid || !message.source) continue
          try {
            await ingestEmail(inbox, message.source)
            fetched++
          } catch (error) {
            console.error(`[imap] couldn't import UID ${message.uid}:`, error instanceof Error ? error.message : error)
          }
          lastUid = Math.max(lastUid, message.uid)
          if (fetched >= 200) break
        }
      }
      await db
        .update(schema.inboxes)
        .set({ syncState: { uidValidity, lastUid, lastSyncAt: new Date().toISOString() }, lastError: null, lastErrorAt: null })
        .where(eq(schema.inboxes.id, inbox.id))
    } finally {
      lock.release()
    }
  } finally {
    await client.logout().catch(() => {})
  }
  return { fetched }
}

/** Checks IMAP credentials (used by the inbox setup form). */
export async function verifyImap(config: EmailConfig, password: string) {
  const server = await mailServer(config.imap.host)
  const client = new ImapFlow({
    host: server.host,
    servername: server.servername,
    port: config.imap.port,
    secure: config.imap.secure,
    auth: { user: config.imap.user || config.smtp.user, pass: password },
    logger: false,
  })
  await client.connect()
  try {
    const lock = await client.getMailboxLock(config.imap.mailbox || "INBOX")
    lock.release()
  } finally {
    await client.logout().catch(() => {})
  }
}
