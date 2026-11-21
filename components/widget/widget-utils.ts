import type { AttachmentDTO, WidgetMessageDTO } from "@/lib/shared/dto"
import type { ConversationStatus } from "@/lib/shared/types"

export interface WidgetLook {
  color: string
  title: string
  subtitle: string
  welcome: string
  replyTime: "minutes" | "hour" | "day"
  preChat: { enabled: boolean; requireEmail: boolean; message: string }
  position: "right" | "left"
}

export interface Availability {
  workspaceName: string
  online: boolean
  withinHours: boolean
  opensAt: string | null
  timezone: string
  agents: { name: string; avatarUrl: string | null }[]
  csatQuestion: string
  emailFollowUp: boolean
}

export interface SessionResponse {
  visitorToken: string
  config: WidgetLook
  availability: Availability
  contact: { name: string; email: string | null } | null
  conversation: { id: string; status: ConversationStatus } | null
  messages: WidgetMessageDTO[]
  lastEventId: number
  /** Identity verification: whether the website vouched for a signed-in visitor. */
  verification: { enabled: boolean; required: boolean; verified: boolean; failed: boolean }
}

/** A message as the widget shows it, including ones still on their way to the server. */
export type ChatMessage = WidgetMessageDTO & {
  conversationId: string | null
  localId?: string
  sending?: boolean
  error?: string
  fileIds?: string[]
}

export type PageInfo = { url?: string; title?: string; referrer?: string }
/** Who the website says the visitor is. `id` and `hash` come together, signed by the website's server. */
export type Identity = { name?: string; email?: string; id?: string; hash?: string }

export class WidgetRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields?: Record<string, string>
  ) {
    super(message)
  }
}

export async function widgetRequest<T>(url: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(
      url,
      body === undefined
        ? { cache: "no-store" }
        : {
            method: "POST",
            headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" },
            body: body instanceof FormData ? body : JSON.stringify(body),
          }
    )
  } catch {
    throw new WidgetRequestError("You seem to be offline. Check your connection and try again.", 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new WidgetRequestError(data?.error ?? "Something went wrong. Please try again.", response.status, data?.fields)
  }
  return data as T
}

/** White or near-black text, whichever reads better on the brand color. */
export function readableOn(hex: string) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return "#ffffff"
  const value = parseInt(match[1], 16)
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
  const onWhite = 1.05 / (luminance + 0.05)
  const onDark = (luminance + 0.05) / 0.06
  return onWhite >= onDark ? "#ffffff" : "#18181b"
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

export function formatClock(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date)
  if (date.toDateString() === now.toDateString()) return time
  if (new Date(now.getTime() - 86_400_000).toDateString() === date.toDateString()) return `Yesterday ${time}`
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date)
}

/** "today at 9:00 AM", "tomorrow at 9:00 AM" or "Monday at 9:00 AM", in the visitor's own time zone. */
export function formatOpening(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date)
  if (date.toDateString() === now.toDateString()) return `today at ${time}`
  if (date.toDateString() === new Date(now.getTime() + 86_400_000).toDateString()) return `tomorrow at ${time}`
  return `${new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date)} at ${time}`
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const REPLY_TIME_TEXT: Record<WidgetLook["replyTime"], string> = {
  minutes: "Typically replies in a few minutes",
  hour: "Typically replies in under an hour",
  day: "Typically replies within a day",
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const isImage = (attachment: AttachmentDTO) => /^image\/(png|jpe?g|gif|webp)$/.test(attachment.contentType)
