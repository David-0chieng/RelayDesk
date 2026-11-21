/**
 * Types shared by the server and the browser (no server-only imports here).
 */

export const CHANNELS = ["widget", "email", "whatsapp", "messenger", "instagram"] as const
export type Channel = (typeof CHANNELS)[number]

export const CONVERSATION_STATUSES = ["open", "pending", "snoozed", "resolved"] as const
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number]

export const PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const
export type Priority = (typeof PRIORITIES)[number]

export const ROLES = ["admin", "agent"] as const
export type Role = (typeof ROLES)[number]

export const AVAILABILITY = ["online", "busy", "offline"] as const
export type Availability = (typeof AVAILABILITY)[number]

export const MESSAGE_TYPES = ["incoming", "outgoing", "note", "activity"] as const
export type MessageType = (typeof MESSAGE_TYPES)[number]

export const MESSAGE_STATUSES = ["pending", "sent", "delivered", "read", "failed"] as const
export type MessageStatus = (typeof MESSAGE_STATUSES)[number]

export interface DaySchedule {
  /** 0 = Sunday … 6 = Saturday */
  day: number
  open: boolean
  /** "08:00" in the workspace time zone */
  start: string
  end: string
}

export interface WorkspaceSettings {
  businessHours: { enabled: boolean; days: DaySchedule[] }
  awayMessage: { enabled: boolean; text: string }
  greeting: { enabled: boolean; text: string }
  csat: { enabled: boolean; question: string }
  autoAssign: { enabled: boolean; maxOpenPerAgent: number | null }
  autoResolve: { enabled: boolean; afterHours: number; message: string }
  defaultSlaPolicyId: string | null
  helpCenter: { enabled: boolean; title: string; intro: string; accentColor: string }
}

export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  businessHours: {
    enabled: false,
    days: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      day,
      open: day >= 1 && day <= 5,
      start: "08:00",
      end: "17:00",
    })),
  },
  awayMessage: {
    enabled: false,
    text: "Thanks for getting in touch! We're away right now and will reply as soon as we're back.",
  },
  greeting: { enabled: false, text: "Hi there! How can we help?" },
  csat: { enabled: true, question: "How would you rate the help you got today?" },
  autoAssign: { enabled: true, maxOpenPerAgent: null },
  autoResolve: {
    enabled: false,
    afterHours: 72,
    message: "We're closing this conversation since we haven't heard back. Reply any time to reopen it.",
  },
  defaultSlaPolicyId: null,
  helpCenter: { enabled: false, title: "Help center", intro: "Answers to common questions.", accentColor: "#f2a428" },
}

export interface NotificationPrefs {
  assigned: boolean
  mention: boolean
  newMessage: boolean
  slaBreach: boolean
  email: boolean
  sound: boolean
  desktop: boolean
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  assigned: true,
  mention: true,
  newMessage: true,
  slaBreach: true,
  email: false,
  sound: true,
  desktop: false,
}

export const NOTIFICATION_TYPES = ["assigned", "mention", "new_message", "new_conversation", "sla_breach"] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

export interface WidgetConfig {
  color: string
  title: string
  subtitle: string
  welcome: string
  replyTime: "minutes" | "hour" | "day"
  preChat: { enabled: boolean; requireEmail: boolean; message: string }
  allowedOrigins: string[]
  position: "right" | "left"
  /** Signed-in visitors proven by an HMAC from the website's server; `required` turns away everyone else. */
  identity: { enabled: boolean; required: boolean }
}

export const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  color: "#f2a428",
  title: "Hi there 👋",
  subtitle: "We usually reply in a few minutes.",
  welcome: "Ask us anything, we're happy to help.",
  replyTime: "minutes",
  preChat: { enabled: true, requireEmail: true, message: "Tell us who you are so we can follow up if you leave." },
  allowedOrigins: [],
  position: "right",
  identity: { enabled: false, required: false },
}

/* ───────────── Public API keys ───────────── */

/** What an API key can reach. Workspace details (GET /v1) are readable by every key. */
export const API_RESOURCES = ["conversations", "contacts"] as const
export type ApiResource = (typeof API_RESOURCES)[number]
export type ApiAccess = "none" | "read" | "write"
export type ApiKeyPermissions = Record<ApiResource, ApiAccess>
export const FULL_API_ACCESS: ApiKeyPermissions = { conversations: "write", contacts: "write" }
