import type {
  Availability,
  Channel,
  ConversationStatus,
  MessageStatus,
  MessageType,
  NotificationType,
  Priority,
  Role,
} from "./types"

export interface AgentDTO {
  id: string
  name: string
  email: string
  jobTitle: string
  avatarUrl: string | null
  role: Role
  availability: Availability
  online: boolean
}

export interface TeamDTO {
  id: string
  name: string
  description: string
  autoAssign: boolean
  memberIds: string[]
}

export interface InboxDTO {
  id: string
  name: string
  channel: Channel
  enabled: boolean
  autoAssign: boolean
  teamId: string | null
  memberIds: string[]
  lastError: string | null
  lastErrorAt: string | null
  /** The public key in the website snippet (website chat inboxes only). */
  widgetToken: string | null
}

export interface LabelDTO {
  id: string
  name: string
  color: string
  description: string
}

export interface ContactDTO {
  id: string
  name: string
  email: string | null
  phone: string | null
  /** The customer's id in your own systems, from imports, the API or a verified website login. */
  identifier: string | null
  company: string
  location: string
  avatarUrl: string | null
  customAttributes: Record<string, string>
  blocked: boolean
  createdAt: string
  lastActivityAt: string | null
}

export interface AttachmentDTO {
  id: string
  fileName: string
  contentType: string
  size: number
  url: string
}

export interface MessageDTO {
  id: string
  conversationId: string
  type: MessageType
  senderType: "contact" | "user" | "system"
  sender: { id: string; name: string; avatarUrl: string | null } | null
  body: string
  html: string | null
  attributes: Record<string, unknown>
  status: MessageStatus
  error: string | null
  attachments: AttachmentDTO[]
  createdAt: string
}

export interface ConversationListItemDTO {
  id: string
  number: number
  status: ConversationStatus
  priority: Priority
  subject: string
  inboxId: string
  channel: Channel
  contact: Pick<ContactDTO, "id" | "name" | "email" | "phone" | "avatarUrl">
  assigneeId: string | null
  teamId: string | null
  labelIds: string[]
  unreadCount: number
  muted: boolean
  lastMessageAt: string
  lastMessagePreview: string
  waitingSince: string | null
  snoozedUntil: string | null
  /** Earliest pending SLA deadline, if any. */
  slaDueAt: string | null
  createdAt: string
}

export interface ReplyWindow {
  /** Free-form replies allowed right now. */
  open: boolean
  /** When the free-reply window closes (WhatsApp, Messenger, Instagram). */
  endsAt: string | null
  /** Why replies are restricted, in plain words. */
  reason: string | null
  /** WhatsApp: a pre-approved template can still be sent. */
  templatesAllowed: boolean
}

export interface ConversationDTO extends ConversationListItemDTO {
  contactSourceId: string | null
  /** Website chats: "verified" when the website vouched for the signed-in visitor; "unverified" when it could have but didn't. */
  identityStatus: "verified" | "unverified" | null
  firstReplyAt: string | null
  resolvedAt: string | null
  firstResponseDueAt: string | null
  nextResponseDueAt: string | null
  resolutionDueAt: string | null
  slaPolicyId: string | null
  meta: Record<string, unknown>
  replyWindow: ReplyWindow
  csat: { rating: number; comment: string; createdAt: string } | null
}

export interface NotificationDTO {
  id: string
  type: NotificationType
  title: string
  body: string
  conversationId: string | null
  conversationNumber: number | null
  actor: { id: string; name: string; avatarUrl: string | null } | null
  readAt: string | null
  createdAt: string
}

export interface CannedResponseDTO {
  id: string
  shortCode: string
  content: string
  pinned: boolean
}

/** Everything the dashboard needs once, on load. */
export interface BootstrapDTO {
  me: AgentDTO & { phone: string; notificationPrefs: import("./types").NotificationPrefs }
  workspace: { id: string; name: string; slug: string; timezone: string; settings: import("./types").WorkspaceSettings; demo: boolean }
  agents: AgentDTO[]
  teams: TeamDTO[]
  inboxes: InboxDTO[]
  labels: LabelDTO[]
  cannedResponses: CannedResponseDTO[]
  counts: FolderCounts
  unreadNotifications: number
  lastEventId: number
  systemMail: boolean
  /** False until the workspace's first conversation, for the getting-started screen. */
  hasConversations: boolean
  /** Shared macros plus this person's own. */
  macros: MacroDTO[]
  /** This person's saved conversation folders. */
  folders: FolderDTO[]
  /** Names for the SLA policies that macros can apply. */
  slaPolicies: { id: string; name: string }[]
}

export interface MacroDTO {
  id: string
  name: string
  visibility: "personal" | "shared"
  actions: { type: import("./automation").ActionType; params: string[] }[]
  ownerId: string | null
  runCount: number
  lastRunAt: string | null
}

/** Saved conversation-list filters: the same keys as the inbox URL (view, status, inbox, team, label, priority, unread, sort, q). */
export interface FolderDTO {
  id: string
  name: string
  filters: Record<string, string>
}

export interface FolderCounts {
  mine: number
  unassigned: number
  all: number
  mentions: number
  snoozed: number
  byInbox: Record<string, number>
  byLabel: Record<string, number>
  byTeam: Record<string, number>
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface ContactNoteDTO {
  id: string
  body: string
  author: { id: string; name: string; avatarUrl: string | null } | null
  createdAt: string
}

export interface ContactListItemDTO extends ContactDTO {
  conversationCount: number
  openCount: number
}

/** A contact with everything the side panel and profile page show. */
export interface ContactDetailDTO {
  contact: ContactDTO
  channels: { inboxId: string; inboxName: string; channel: Channel; handle: string | null; verified: boolean }[]
  stats: {
    conversations: number
    open: number
    csatAverage: number | null
    /** Share of ratings that were 4 or 5, as a percentage. */
    csatScore: number | null
    csatCount: number
    /** Seconds, averaged over this contact's conversations. */
    avgFirstResponse: number | null
  }
  conversations: Pick<
    ConversationListItemDTO,
    "id" | "number" | "status" | "inboxId" | "channel" | "subject" | "lastMessageAt" | "lastMessagePreview" | "assigneeId"
  >[]
  notes: ContactNoteDTO[]
  /** Other contacts with the same email or phone, which an agent may want to merge. */
  possibleDuplicates: Pick<ContactDTO, "id" | "name" | "email" | "phone">[]
}

/* ───────────────────────── Widget (website visitor) ───────────────────────── */

export interface WidgetMessageDTO {
  id: string
  type: "incoming" | "outgoing"
  body: string
  sender: { name: string; avatarUrl: string | null } | null
  attachments: AttachmentDTO[]
  /** Satisfaction survey prompt or answer, when this message is one. */
  csat?: { rating: number | null; comment: string | null } | null
  status: MessageStatus
  createdAt: string
}

export interface WidgetStateDTO {
  visitorToken: string
  contact: { name: string; email: string | null } | null
  conversation: { id: string; status: ConversationStatus } | null
  messages: WidgetMessageDTO[]
  lastEventId: number
}
