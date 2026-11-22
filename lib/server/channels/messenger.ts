import "server-only"

import { and, eq } from "drizzle-orm"

import { db, schema } from "../db"
import { ingestIncoming, markOutgoingRead, plainMentions, recordEcho, updateMessageStatus } from "../services/conversations"
import { replyWindow } from "../services/serialize"
import { fileUrl, fetchRemoteFile } from "../storage"
import { DeliveryError, inboxSecrets, type InboxRow, type OutgoingContext } from "./dispatch"
import { extensionFor, graph } from "./meta"
import { splitText, utf8Bytes } from "./split-text"

export interface MessengerConfig {
  pageId: string
  pageName: string
  humanAgentTag?: boolean
}
export interface MessengerSecrets {
  pageAccessToken: string
  appSecret: string
  verifyToken: string
}

interface MessagingAttachment {
  type: string
  payload?: { url?: string; title?: string; coordinates?: { lat: number; long: number } }
}

export interface MessagingEvent {
  sender?: { id: string }
  recipient?: { id: string }
  timestamp?: number
  message?: {
    mid: string
    text?: string
    attachments?: MessagingAttachment[]
    quick_reply?: { payload: string }
    is_echo?: boolean
    is_deleted?: boolean
    reply_to?: { mid?: string; story?: { url?: string; id?: string } }
  }
  postback?: { title?: string; payload?: string; mid?: string }
  delivery?: { mids?: string[]; watermark?: number }
  read?: { watermark?: number; mid?: string }
  reaction?: { mid?: string; action?: "react" | "unreact"; emoji?: string }
}

export interface MessagingWebhook {
  object?: string
  entry?: { id?: string; time?: number; messaging?: MessagingEvent[] }[]
}

async function downloadAttachments(attachments: MessagingAttachment[] = []) {
  const files = []
  const notes: string[] = []
  for (const [index, attachment] of attachments.entries()) {
    if (attachment.type === "location" && attachment.payload?.coordinates) {
      const { lat, long } = attachment.payload.coordinates
      notes.push(`📍 https://maps.google.com/?q=${lat},${long}`)
      continue
    }
    const url = attachment.payload?.url
    if (!url) continue
    try {
      const file = await fetchRemoteFile(url)
      files.push({ data: file.data, contentType: file.contentType, fileName: `${attachment.type}-${index + 1}.${extensionFor(file.contentType)}` })
    } catch {
      notes.push(`Attachment: ${url}`)
    }
  }
  return { files, notes }
}

/** Shared by Messenger and Instagram: both deliver the same "messaging" events. */
export async function handleMessagingWebhook(
  inbox: InboxRow,
  payload: MessagingWebhook,
  options: { ownId: string; lookupProfile: (id: string) => Promise<{ name?: string | null; avatarUrl?: string | null }> }
) {
  for (const entry of payload.entry ?? []) {
    // One Meta app can serve several Pages or accounts, all signed with the same app secret.
    if (entry.id && entry.id !== options.ownId) continue
    for (const event of entry.messaging ?? []) {
      if (event.sender?.id !== options.ownId && event.recipient?.id !== options.ownId) continue
      const at = event.timestamp ? new Date(event.timestamp) : new Date()
      const fromPage = event.sender?.id === options.ownId
      const customerId = fromPage ? event.recipient?.id : event.sender?.id
      if (!customerId) continue

      if (event.read) {
        if (event.read.watermark) await markOutgoingRead(inbox, customerId, new Date(event.read.watermark))
        else if (event.read.mid) {
          const [read] = await db
            .select({ createdAt: schema.messages.createdAt })
            .from(schema.messages)
            .where(and(eq(schema.messages.workspaceId, inbox.workspaceId), eq(schema.messages.externalId, event.read.mid)))
          await markOutgoingRead(inbox, customerId, read?.createdAt ?? at)
        }
        continue
      }
      if (event.delivery) {
        for (const mid of event.delivery.mids ?? []) {
          const [delivered] = await db
            .select({ id: schema.messages.id })
            .from(schema.messages)
            .where(and(eq(schema.messages.workspaceId, inbox.workspaceId), eq(schema.messages.externalId, mid)))
          if (delivered) await updateMessageStatus(inbox.workspaceId, delivered.id, { status: "delivered" })
        }
        continue
      }

      if (event.message?.is_deleted) continue
      if (event.message?.is_echo || fromPage) {
        if (!event.message) continue
        const { files, notes } = await downloadAttachments(event.message.attachments)
        await recordEcho({
          inbox,
          customerSourceId: customerId,
          body: [event.message.text ?? "", ...notes].filter(Boolean).join("\n"),
          externalId: event.message.mid,
          attachments: files,
          at,
        })
        continue
      }

      let body = ""
      const attributes: Record<string, unknown> = {}
      let externalId: string | null = null
      let files: { data: Buffer; fileName: string; contentType: string }[] = []
      if (event.message) {
        externalId = event.message.mid
        const downloaded = await downloadAttachments(event.message.attachments)
        files = downloaded.files
        body = [event.message.text ?? "", ...downloaded.notes].filter(Boolean).join("\n")
        if (event.message.quick_reply) attributes.quickReply = event.message.quick_reply.payload
        if (event.message.reply_to?.story) {
          attributes.storyReply = event.message.reply_to.story
          body = body ? `Replied to your story: ${body}` : "Replied to your story"
        } else if (event.message.reply_to?.mid) attributes.replyTo = event.message.reply_to.mid
      } else if (event.postback) {
        externalId = event.postback.mid ?? null
        body = event.postback.title ?? event.postback.payload ?? ""
        attributes.postback = event.postback
      } else if (event.reaction) {
        if (event.reaction.action === "unreact") continue
        body = `Reacted ${event.reaction.emoji ?? "❤️"}`
        attributes.reaction = event.reaction
        externalId = event.reaction.mid ? `${event.reaction.mid}:reaction:${event.timestamp ?? ""}` : null
      } else continue

      const profile = await options.lookupProfile(customerId).catch(() => ({}) as { name?: string | null; avatarUrl?: string | null })
      await ingestIncoming({
        workspaceId: inbox.workspaceId,
        inbox,
        sourceId: customerId,
        contact: { name: profile.name ?? null, avatarUrl: profile.avatarUrl ?? null },
        body,
        attributes,
        externalId,
        attachments: files,
        mode: "thread",
        at,
      })
    }
  }
}

const attachmentType = (contentType: string) =>
  contentType.startsWith("image/") ? "image" : contentType.startsWith("video/") ? "video" : contentType.startsWith("audio/") ? "audio" : "file"

/** Sends text and attachments through a Messenger-style Send API. */
export async function sendMessaging(
  context: OutgoingContext,
  send: (message: Record<string, unknown>, tagged: boolean) => Promise<{ message_id?: string }>
) {
  const { message, files, conversation, inbox } = context
  // Past 24 hours, Messenger/Instagram only accept replies a person wrote, tagged HUMAN_AGENT (if the app has that permission).
  const window = replyWindow(conversation, inbox.channel, inbox.config, message.senderType === "user" ? "person" : "automatic")
  if (!window.open) throw new DeliveryError(window.reason ?? "This customer can't receive replies right now.")
  const tagged = Boolean(conversation.lastIncomingAt && Date.now() - conversation.lastIncomingAt.getTime() > 24 * 3_600_000)

  let externalId: string | null = null
  for (const file of files) {
    const result = await send(
      { attachment: { type: attachmentType(file.contentType), payload: { url: fileUrl(file.id, { absolute: true }), is_reusable: false } } },
      tagged
    )
    externalId = result.message_id ?? externalId
  }
  const text = plainMentions(message.body).trim()
  // Instagram takes 1,000 bytes of text per message; Messenger 2,000 characters.
  const pieces = inbox.channel === "instagram" ? splitText(text, 1000, utf8Bytes) : splitText(text, 1900)
  for (const piece of pieces) {
    const result = await send({ text: piece }, tagged)
    externalId = result.message_id ?? externalId
  }
  return { externalId }
}

export async function sendMessenger(context: OutgoingContext) {
  const secrets = inboxSecrets<MessengerSecrets>(context.inbox)
  const config = context.inbox.config as unknown as MessengerConfig
  if (!secrets.pageAccessToken || !config.pageId) throw new DeliveryError("This Messenger inbox isn't connected yet. Add the page ID and page access token in Settings → Inboxes.")
  if (!context.sourceId) throw new DeliveryError("This customer has no Messenger id on file.")
  return sendMessaging(context, (message, tagged) =>
    graph<{ message_id?: string }>(`${config.pageId}/messages`, {
      token: secrets.pageAccessToken!,
      authInQuery: true,
      body: {
        recipient: { id: context.sourceId },
        messaging_type: tagged ? "MESSAGE_TAG" : "RESPONSE",
        ...(tagged ? { tag: "HUMAN_AGENT" } : {}),
        message,
      },
    })
  )
}

export async function messengerProfile(inbox: InboxRow, psid: string) {
  const secrets = inboxSecrets<MessengerSecrets>(inbox)
  if (!secrets.pageAccessToken) return {}
  const profile = await graph<{ first_name?: string; last_name?: string; name?: string; profile_pic?: string }>(psid, {
    token: secrets.pageAccessToken,
    authInQuery: true,
    query: { fields: "first_name,last_name,profile_pic" },
  })
  return {
    name: profile.name ?? ([profile.first_name, profile.last_name].filter(Boolean).join(" ") || null),
    avatarUrl: profile.profile_pic ?? null,
  }
}

export async function handleMessengerWebhook(inbox: InboxRow, payload: MessagingWebhook) {
  const config = inbox.config as unknown as MessengerConfig
  await handleMessagingWebhook(inbox, payload, {
    ownId: config.pageId,
    lookupProfile: (psid) => messengerProfile(inbox, psid),
  })
}

export async function verifyMessenger(pageId: string, pageAccessToken: string) {
  return graph<{ id: string; name?: string }>(pageId, { token: pageAccessToken, authInQuery: true, query: { fields: "id,name" } })
}

/** Subscribes the page to this app's webhook so messages start arriving. */
export async function subscribeMessengerPage(pageId: string, pageAccessToken: string) {
  return graph<{ success?: boolean }>(`${pageId}/subscribed_apps`, {
    token: pageAccessToken,
    authInQuery: true,
    method: "POST",
    query: { subscribed_fields: "messages,messaging_postbacks,message_deliveries,message_reads,message_echoes,message_reactions" },
  })
}
