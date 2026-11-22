import "server-only"

import type {
  AgentDTO,
  AttachmentDTO,
  ContactDTO,
  ConversationDTO,
  ConversationListItemDTO,
  MessageDTO,
  ReplyWindow,
  WidgetMessageDTO,
} from "@/lib/shared/dto"
import type { Channel } from "@/lib/shared/types"

import { schema } from "../db"
import { fileUrl } from "../storage"
import { isOnline, type MemberRow } from "./context"

type ConversationRow = typeof schema.conversations.$inferSelect
type ContactRow = typeof schema.contacts.$inferSelect
type MessageRow = typeof schema.messages.$inferSelect
type FileRow = typeof schema.files.$inferSelect

export const iso = (date: Date | null | undefined) => (date ? date.toISOString() : null)
export const avatarUrl = (fileId: string | null | undefined) => (fileId ? fileUrl(fileId) : null)

export function agentDTO(member: MemberRow, now = Date.now()): AgentDTO {
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    jobTitle: member.jobTitle,
    avatarUrl: avatarUrl(member.avatarFileId),
    role: member.role,
    availability: member.availability,
    online: isOnline(member, now),
  }
}

export function contactDTO(contact: ContactRow): ContactDTO {
  return {
    id: contact.id,
    name: contact.name || contact.email || contact.phone || "Visitor",
    email: contact.email,
    phone: contact.phone,
    identifier: contact.identifier,
    company: contact.company,
    location: contact.location,
    avatarUrl: contact.avatarUrl,
    customAttributes: contact.customAttributes,
    blocked: contact.blocked,
    createdAt: contact.createdAt.toISOString(),
    lastActivityAt: iso(contact.lastActivityAt),
  }
}

export function attachmentDTO(file: FileRow): AttachmentDTO {
  return { id: file.id, fileName: file.fileName, contentType: file.contentType, size: file.size, url: fileUrl(file.id) }
}

export function messageDTO(
  message: MessageRow,
  files: FileRow[],
  people: { agents: Map<string, MemberRow>; contact?: Pick<ContactRow, "id" | "name" | "email" | "phone" | "avatarUrl"> | null }
): MessageDTO {
  let sender: MessageDTO["sender"] = null
  if (message.senderType === "user" && message.senderId) {
    const agent = people.agents.get(message.senderId)
    sender = { id: message.senderId, name: agent?.name ?? "Former teammate", avatarUrl: avatarUrl(agent?.avatarFileId) }
  } else if (message.senderType === "contact" && people.contact) {
    const contact = people.contact
    sender = { id: contact.id, name: contact.name || contact.email || contact.phone || "Visitor", avatarUrl: contact.avatarUrl }
  }
  return {
    id: message.id,
    conversationId: message.conversationId,
    type: message.type,
    senderType: message.senderType,
    sender,
    body: message.body,
    html: message.html,
    attributes: message.attributes,
    status: message.status,
    error: message.error,
    attachments: files.map(attachmentDTO),
    createdAt: message.createdAt.toISOString(),
  }
}

/** What a website visitor may see of a message: never notes, activity or internal fields. */
export function widgetMessageDTO(message: MessageRow, files: FileRow[], agents: Map<string, MemberRow>): WidgetMessageDTO | null {
  if (message.type !== "incoming" && message.type !== "outgoing") return null
  const agent = message.senderType === "user" && message.senderId ? agents.get(message.senderId) : undefined
  const csat = message.attributes.csat as { rating?: number | null; comment?: string | null } | undefined
  return {
    id: message.id,
    type: message.type,
    body: message.body,
    sender:
      message.type === "outgoing"
        ? { name: agent?.name.split(" ")[0] ?? "Support", avatarUrl: avatarUrl(agent?.avatarFileId) }
        : null,
    attachments: files.map(attachmentDTO),
    csat: csat ? { rating: csat.rating ?? null, comment: csat.comment ?? null } : undefined,
    status: message.status,
    createdAt: message.createdAt.toISOString(),
  }
}

const WINDOW_HOURS: Partial<Record<Channel, number>> = { whatsapp: 24, messenger: 24, instagram: 24 }
/** Messenger and Instagram allow agent replies for 7 days with the HUMAN_AGENT tag. */
const HUMAN_AGENT_DAYS = 7

/**
 * Whether the channel still takes messages in this conversation. Messenger and Instagram allow 7 days
 * with Meta's human agent tag, but only for messages a person writes; automatic ones get 24 hours.
 */
export function replyWindow(
  conversation: Pick<ConversationRow, "lastIncomingAt">,
  channel: Channel,
  inboxConfig: Record<string, unknown> = {},
  sender: "person" | "automatic" = "person"
): ReplyWindow {
  const hours = WINDOW_HOURS[channel]
  if (!hours) return { open: true, endsAt: null, reason: null, templatesAllowed: false }
  const last = conversation.lastIncomingAt?.getTime()
  const tagAllowed = channel !== "whatsapp" && inboxConfig.humanAgentTag === true
  const humanAgent = tagAllowed && sender === "person"
  const windowMs = (humanAgent ? HUMAN_AGENT_DAYS * 24 : hours) * 3_600_000
  const endsAt = last ? new Date(last + windowMs) : null
  const open = Boolean(endsAt && endsAt.getTime() > Date.now())
  const label = channel === "whatsapp" ? "WhatsApp" : channel === "messenger" ? "Messenger" : "Instagram"
  return {
    open,
    endsAt: iso(endsAt),
    reason: open
      ? null
      : channel === "whatsapp"
        ? "It's been more than 24 hours since the customer's last message, so WhatsApp only allows an approved template now."
        : tagAllowed && !humanAgent
          ? "It's been more than 24 hours since the customer's last message, and after that Meta only accepts replies written by a person."
          : `It's been more than ${humanAgent ? "7 days" : "24 hours"} since the customer's last message, so ${label} won't deliver a reply until they write again.`,
    templatesAllowed: channel === "whatsapp",
  }
}

export function slaDueAt(conversation: ConversationRow): Date | null {
  if (conversation.status === "resolved") return null
  const pending: Date[] = []
  if (!conversation.firstReplyAt && conversation.firstResponseDueAt) pending.push(conversation.firstResponseDueAt)
  if (conversation.firstReplyAt && conversation.waitingSince && conversation.nextResponseDueAt) pending.push(conversation.nextResponseDueAt)
  if (conversation.resolutionDueAt) pending.push(conversation.resolutionDueAt)
  return pending.length ? new Date(Math.min(...pending.map((date) => date.getTime()))) : null
}

export function conversationListItemDTO(
  conversation: ConversationRow,
  contact: Pick<ContactRow, "id" | "name" | "email" | "phone" | "avatarUrl">,
  channel: Channel,
  labelIds: string[]
): ConversationListItemDTO {
  return {
    id: conversation.id,
    number: conversation.number,
    status: conversation.status,
    priority: conversation.priority,
    subject: conversation.subject,
    inboxId: conversation.inboxId,
    channel,
    contact: {
      id: contact.id,
      name: contact.name || contact.email || contact.phone || "Visitor",
      email: contact.email,
      phone: contact.phone,
      avatarUrl: contact.avatarUrl,
    },
    assigneeId: conversation.assigneeId,
    teamId: conversation.teamId,
    labelIds,
    unreadCount: conversation.unreadCount,
    muted: conversation.muted,
    lastMessageAt: conversation.lastMessageAt.toISOString(),
    lastMessagePreview: conversation.lastMessagePreview,
    waitingSince: iso(conversation.waitingSince),
    snoozedUntil: iso(conversation.snoozedUntil),
    slaDueAt: iso(slaDueAt(conversation)),
    createdAt: conversation.createdAt.toISOString(),
  }
}

export function conversationDTO(
  conversation: ConversationRow,
  contact: ContactRow,
  channel: Channel,
  labelIds: string[],
  extra: {
    sourceId: string | null
    inboxConfig: Record<string, unknown>
    csat: { rating: number; comment: string; createdAt: Date } | null
  }
): ConversationDTO {
  return {
    ...conversationListItemDTO(conversation, contact, channel, labelIds),
    contactSourceId: extra.sourceId,
    identityStatus:
      channel !== "widget"
        ? null
        : extra.sourceId?.startsWith("user:")
          ? "verified"
          : (extra.inboxConfig.identity as { enabled?: boolean } | undefined)?.enabled
            ? "unverified"
            : null,
    firstReplyAt: iso(conversation.firstReplyAt),
    resolvedAt: iso(conversation.resolvedAt),
    firstResponseDueAt: iso(conversation.firstResponseDueAt),
    nextResponseDueAt: iso(conversation.nextResponseDueAt),
    resolutionDueAt: iso(conversation.resolutionDueAt),
    slaPolicyId: conversation.slaPolicyId,
    meta: conversation.meta,
    replyWindow: replyWindow(conversation, channel, extra.inboxConfig),
    csat: extra.csat ? { ...extra.csat, createdAt: extra.csat.createdAt.toISOString() } : null,
  }
}

/** One-line preview for conversation lists and notifications. */
export function previewOf(body: string, attachmentCount = 0) {
  const text = body.replace(/\s+/g, " ").trim()
  if (text) return text.slice(0, 160)
  if (attachmentCount) return attachmentCount === 1 ? "📎 Attachment" : `📎 ${attachmentCount} attachments`
  return ""
}
