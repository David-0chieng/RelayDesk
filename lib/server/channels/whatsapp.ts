import "server-only"

import { and, desc, eq } from "drizzle-orm"

import { db, schema } from "../db"
import { ingestIncoming, plainMentions, updateMessageStatus } from "../services/conversations"
import { readFileBuffer } from "../storage"
import { DeliveryError, inboxSecrets, type InboxRow, type OutgoingContext } from "./dispatch"
import { downloadWithToken, extensionFor, graph } from "./meta"
import { splitText } from "./split-text"

export interface WhatsAppConfig {
  phoneNumberId: string
  wabaId: string
  displayPhoneNumber: string
}
export interface WhatsAppSecrets {
  accessToken: string
  appSecret: string
  verifyToken: string
}

const configOf = (inbox: InboxRow) => inbox.config as unknown as WhatsAppConfig

interface WaMedia {
  id: string
  mime_type?: string
  caption?: string
  filename?: string
  voice?: boolean
}

interface WaMessage {
  /** The sender's phone number. Left out for people with a WhatsApp username whose number Meta can't share. */
  from?: string
  /** The business-scoped user id, like "KE.13491208655302741918". Always there. */
  from_user_id?: string
  id: string
  timestamp: string
  type: string
  text?: { body: string }
  image?: WaMedia
  video?: WaMedia
  audio?: WaMedia
  document?: WaMedia
  sticker?: WaMedia
  location?: { latitude: number; longitude: number; name?: string; address?: string }
  contacts?: { name?: { formatted_name?: string }; phones?: { phone?: string }[] }[]
  interactive?: { type: string; button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string; description?: string } }
  button?: { text: string; payload?: string }
  reaction?: { message_id: string; emoji?: string }
  context?: { id?: string; from?: string }
  errors?: { code: number; title?: string; message?: string }[]
}

interface WaStatus {
  id: string
  status: "sent" | "delivered" | "read" | "failed"
  recipient_id: string
  errors?: { code: number; title?: string; message?: string; error_data?: { details?: string } }[]
}

export interface WaWebhook {
  object?: string
  entry?: {
    changes?: {
      field?: string
      value?: {
        metadata?: { phone_number_id?: string }
        contacts?: { wa_id?: string; user_id?: string; profile?: { name?: string; username?: string } }[]
        messages?: WaMessage[]
        statuses?: WaStatus[]
      }
    }[]
  }[]
}

/** Phone numbers come as digits only; business-scoped ids start with a country code and a dot. */
const isPhoneId = (sourceId: string) => /^\d+$/.test(sourceId)

/**
 * Which identity a message belongs to. Customers are keyed by phone number, as before usernames,
 * unless they're already known by their business-scoped id (they first wrote without a number).
 */
async function senderSourceId(inbox: InboxRow, message: WaMessage) {
  const userId = message.from_user_id
  if (userId && message.from) {
    const [known] = await db
      .select({ id: schema.contactIdentities.id })
      .from(schema.contactIdentities)
      .where(and(eq(schema.contactIdentities.inboxId, inbox.id), eq(schema.contactIdentities.sourceId, userId)))
      .limit(1)
    if (known) return userId
  }
  return message.from ?? userId ?? null
}

/** Records the customer's other id too, so their next message finds them with either one. */
async function linkIdentity(inbox: InboxRow, contactId: string, sourceId: string) {
  await db.insert(schema.contactIdentities).values({ workspaceId: inbox.workspaceId, contactId, inboxId: inbox.id, sourceId }).onConflictDoNothing()
}

async function downloadMedia(token: string, mediaId: string) {
  const meta = await graph<{ url: string; mime_type?: string; file_size?: number }>(mediaId, { token })
  const file = await downloadWithToken(meta.url, token)
  return { data: file.data, contentType: meta.mime_type ?? file.contentType }
}

function describe(message: WaMessage): { body: string; attributes: Record<string, unknown> } {
  switch (message.type) {
    case "text":
      return { body: message.text?.body ?? "", attributes: {} }
    case "location": {
      const place = message.location!
      const label = [place.name, place.address].filter(Boolean).join(", ")
      return {
        body: `📍 ${label || "Shared a location"}\nhttps://maps.google.com/?q=${place.latitude},${place.longitude}`,
        attributes: { location: place },
      }
    }
    case "contacts": {
      const cards = (message.contacts ?? []).map((card) => [card.name?.formatted_name, ...(card.phones ?? []).map((phone) => phone.phone)].filter(Boolean).join(" · "))
      return { body: `👤 Shared ${cards.length === 1 ? "a contact" : "contacts"}:\n${cards.join("\n")}`, attributes: { contacts: message.contacts } }
    }
    case "interactive": {
      const reply = message.interactive?.button_reply ?? message.interactive?.list_reply
      return { body: reply?.title ?? "", attributes: { interactive: message.interactive } }
    }
    case "button":
      return { body: message.button?.text ?? "", attributes: { button: message.button } }
    case "reaction":
      return {
        body: message.reaction?.emoji ? `Reacted ${message.reaction.emoji}` : "Removed a reaction",
        attributes: { reaction: message.reaction },
      }
    case "unsupported":
      return { body: "Sent a message type RelayDesk can't show yet. Open WhatsApp on your phone to see it.", attributes: { unsupported: message.errors } }
    default: {
      const media = message.image ?? message.video ?? message.audio ?? message.document ?? message.sticker
      return { body: media?.caption ?? "", attributes: media?.voice ? { voiceNote: true } : {} }
    }
  }
}

export async function handleWhatsAppWebhook(inbox: InboxRow, payload: WaWebhook) {
  const secrets = inboxSecrets<WhatsAppSecrets>(inbox)
  const config = configOf(inbox)
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value
      if (!value || change.field !== "messages") continue
      if (value.metadata?.phone_number_id && config.phoneNumberId && value.metadata.phone_number_id !== config.phoneNumberId) continue
      const profileOf = (message: WaMessage) =>
        (value.contacts ?? []).find((contact) => (message.from && contact.wa_id === message.from) || (message.from_user_id && contact.user_id === message.from_user_id))?.profile

      for (const message of value.messages ?? []) {
        const sourceId = await senderSourceId(inbox, message)
        if (!sourceId) continue
        const profile = profileOf(message)
        const { body, attributes } = describe(message)
        const media = message.image ?? message.video ?? message.audio ?? message.document ?? message.sticker
        const attachments = []
        if (media?.id && secrets.accessToken) {
          try {
            const file = await downloadMedia(secrets.accessToken, media.id)
            attachments.push({
              data: file.data,
              contentType: file.contentType,
              fileName: media.filename ?? `${message.type}-${message.id.slice(-8)}.${extensionFor(file.contentType)}`,
            })
          } catch (error) {
            attributes.mediaError = error instanceof Error ? error.message : "Couldn't download media"
          }
        }
        if (message.context?.id) attributes.replyTo = message.context.id
        const result = await ingestIncoming({
          workspaceId: inbox.workspaceId,
          inbox,
          sourceId,
          contact: { name: profile?.name || (profile?.username ? `@${profile.username}` : null), phone: message.from ? `+${message.from}` : null },
          body,
          attributes: { whatsappType: message.type, ...attributes },
          externalId: message.id,
          attachments,
          mode: "thread",
          at: new Date(Number(message.timestamp) * 1000),
        })
        const otherId = sourceId === message.from ? message.from_user_id : message.from
        if (otherId && !result.duplicate) await linkIdentity(inbox, result.contactId, otherId)
      }

      for (const status of value.statuses ?? []) {
        const [message] = await db
          .select({ id: schema.messages.id })
          .from(schema.messages)
          .where(and(eq(schema.messages.workspaceId, inbox.workspaceId), eq(schema.messages.externalId, status.id)))
          .limit(1)
        if (!message) continue
        const error = status.errors?.[0]
        await updateMessageStatus(inbox.workspaceId, message.id, {
          status: status.status,
          error: error ? `${error.title ?? "Delivery failed"} (${error.code})${error.error_data?.details ? `: ${error.error_data.details}` : ""}` : null,
        })
      }
    }
  }
}

const mediaKind = (contentType: string): "image" | "video" | "audio" | "document" | "sticker" => {
  if (/^image\/(jpeg|png)$/.test(contentType)) return "image"
  if (contentType === "image/webp") return "sticker"
  if (/^video\/(mp4|3gpp)$/.test(contentType)) return "video"
  if (/^audio\//.test(contentType)) return "audio"
  return "document"
}

export async function sendWhatsApp(context: OutgoingContext) {
  const { inbox, message, files } = context
  const secrets = inboxSecrets<WhatsAppSecrets>(inbox)
  const config = configOf(inbox)
  if (!secrets.accessToken || !config.phoneNumberId) throw new DeliveryError("This WhatsApp inbox isn't connected yet. Add the phone number ID and access token in Settings → Inboxes.")
  const to = context.sourceId
  if (!to) throw new DeliveryError("This customer has no WhatsApp number on file.")
  const token = secrets.accessToken
  // Customers who only ever wrote with a username are reached by their business-scoped id.
  const recipient = isPhoneId(to) ? { to } : { recipient: to }
  const send = (payload: Record<string, unknown>) =>
    graph<{ messages?: { id: string }[] }>(`${config.phoneNumberId}/messages`, {
      token,
      body: { messaging_product: "whatsapp", recipient_type: "individual", ...recipient, ...payload },
    })

  const template = message.attributes.template as { name: string; language: string; params: string[] } | undefined
  if (template) {
    const result = await send({
      type: "template",
      template: {
        name: template.name,
        language: { code: template.language },
        components: template.params.length
          ? [{ type: "body", parameters: template.params.map((text) => ({ type: "text", text })) }]
          : undefined,
      },
    })
    return { externalId: result.messages?.[0]?.id ?? null }
  }

  const text = plainMentions(message.body).trim()
  let externalId: string | null = null
  let captionUsed = false
  for (const file of files) {
    const data = await readFileBuffer(file)
    if (!data) continue
    const kind = mediaKind(file.contentType)
    const form = new FormData()
    form.set("messaging_product", "whatsapp")
    form.set("type", file.contentType)
    form.set("file", new Blob([new Uint8Array(data)], { type: file.contentType }), file.fileName)
    const uploaded = await graph<{ id: string }>(`${config.phoneNumberId}/media`, { token, form })
    // Captions are limited to 1,024 characters; longer text goes in its own message.
    const caption = !captionUsed && text && text.length <= 1024 && kind !== "audio" && kind !== "sticker" ? text : undefined
    if (caption) captionUsed = true
    const result = await send({
      type: kind,
      [kind]: { id: uploaded.id, ...(caption ? { caption } : {}), ...(kind === "document" ? { filename: file.fileName } : {}) },
    })
    externalId = result.messages?.[0]?.id ?? externalId
  }
  if (text && !captionUsed) {
    for (const piece of splitText(text, 4096)) {
      const result = await send({ type: "text", text: { body: piece, preview_url: /https?:\/\//.test(piece) } })
      externalId = result.messages?.[0]?.id ?? externalId
    }
  }
  return { externalId }
}

/** Shows the customer blue ticks once an agent has opened the chat. */
export async function markWhatsAppRead(inbox: InboxRow, conversationId: string) {
  const secrets = inboxSecrets<WhatsAppSecrets>(inbox)
  const config = configOf(inbox)
  if (!secrets.accessToken || !config.phoneNumberId) return
  const [last] = await db
    .select({ externalId: schema.messages.externalId })
    .from(schema.messages)
    .where(and(eq(schema.messages.conversationId, conversationId), eq(schema.messages.type, "incoming")))
    .orderBy(desc(schema.messages.createdAt))
    .limit(1)
  if (!last?.externalId?.startsWith("wamid.")) return
  await graph(`${config.phoneNumberId}/messages`, {
    token: secrets.accessToken,
    body: { messaging_product: "whatsapp", status: "read", message_id: last.externalId },
  }).catch(() => {})
}

export interface WhatsAppTemplate {
  name: string
  language: string
  category: string
  status: string
  body: string
  /** Number of {{n}} placeholders in the body. */
  params: number
}

export async function listWhatsAppTemplates(inbox: InboxRow): Promise<WhatsAppTemplate[]> {
  const secrets = inboxSecrets<WhatsAppSecrets>(inbox)
  const config = configOf(inbox)
  if (!secrets.accessToken || !config.wabaId) return []
  const result = await graph<{ data: { name: string; language: string; category: string; status: string; components?: { type: string; text?: string }[] }[] }>(
    `${config.wabaId}/message_templates`,
    { token: secrets.accessToken, query: { fields: "name,language,category,status,components", limit: "200" } }
  )
  return result.data
    .filter((template) => template.status === "APPROVED")
    .map((template) => {
      const body = template.components?.find((component) => component.type === "BODY")?.text ?? ""
      return {
        name: template.name,
        language: template.language,
        category: template.category,
        status: template.status,
        body,
        params: new Set(body.match(/\{\{\d+\}\}/g) ?? []).size,
      }
    })
}

/** Confirms the token and phone number id work (used by the inbox setup form). */
export async function verifyWhatsApp(phoneNumberId: string, accessToken: string) {
  return graph<{ display_phone_number?: string; verified_name?: string }>(phoneNumberId, {
    token: accessToken,
    query: { fields: "display_phone_number,verified_name" },
  })
}
