import { sql } from "drizzle-orm"
import {
  bigserial,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core"

import {
  AVAILABILITY,
  CHANNELS,
  CONVERSATION_STATUSES,
  FULL_API_ACCESS,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  NOTIFICATION_TYPES,
  PRIORITIES,
  ROLES,
  type ApiKeyPermissions,
  type NotificationPrefs,
  type WorkspaceSettings,
} from "../../shared/types"

// Column names are generated in snake_case (see `casing` in drizzle.config.ts and lib/server/db).

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" })
const time = () => timestamp({ withTimezone: true })
const createdAt = () => time().notNull().defaultNow()
const updatedAt = () =>
  time()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date())
const id = () => uuid().primaryKey().defaultRandom()
const workspaceRef = () =>
  uuid()
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" })

/* ───────────────────────────── Accounts ───────────────────────────── */

export const workspaces = pgTable("workspaces", {
  id: id(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  timezone: text().notNull().default("Africa/Nairobi"),
  /** Last conversation number handed out; conversations show as #1, #2, … per workspace. */
  conversationSeq: integer().notNull().default(0),
  settings: jsonb().$type<Partial<WorkspaceSettings>>().notNull().default({}),
  /** The public demo workspace (lib/server/demo): rebuilt every day, never sends email or channel messages. */
  demo: boolean().notNull().default(false),
  /** Lease for the background tick, so only one server instance runs it at a time. */
  tickLeaseUntil: time(),
  lastTickAt: time(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text().notNull(),
    name: text().notNull(),
    passwordHash: text().notNull(),
    jobTitle: text().notNull().default(""),
    phone: text().notNull().default(""),
    avatarFileId: uuid().references((): AnyPgColumn => files.id, { onDelete: "set null" }),
    failedLogins: integer().notNull().default(0),
    lockedUntil: time(),
    lastLoginAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(sql`lower(${t.email})`)]
)

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    workspaceId: workspaceRef(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text({ enum: ROLES }).notNull().default("agent"),
    availability: text({ enum: AVAILABILITY }).notNull().default("online"),
    lastSeenAt: time(),
    /** Last time auto-assignment gave this person a conversation (round-robin order). */
    lastAutoAssignedAt: time(),
    notificationPrefs: jsonb().$type<Partial<NotificationPrefs>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("memberships_workspace_user").on(t.workspaceId, t.userId), index("memberships_user").on(t.userId)]
)

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie token; the token itself is never stored. */
    id: text().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }),
    userAgent: text().notNull().default(""),
    ip: text().notNull().default(""),
    createdAt: createdAt(),
    lastUsedAt: time().notNull().defaultNow(),
    expiresAt: time().notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)]
)

export const invites = pgTable(
  "invites",
  {
    id: id(),
    workspaceId: workspaceRef(),
    email: text().notNull(),
    role: text({ enum: ROLES }).notNull().default("agent"),
    tokenHash: text().notNull().unique(),
    invitedById: uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    expiresAt: time().notNull(),
    acceptedAt: time(),
    revokedAt: time(),
  },
  (t) => [index("invites_workspace").on(t.workspaceId)]
)

export const passwordResets = pgTable("password_resets", {
  tokenHash: text().primaryKey(),
  userId: uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  expiresAt: time().notNull(),
  usedAt: time(),
})

/** Fixed-window counters shared by every server instance (login attempts, widget spam, …). */
export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull().default(0),
  resetAt: time().notNull(),
})

export const teams = pgTable(
  "teams",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    description: text().notNull().default(""),
    /** Include the team's members when auto-assigning conversations routed to this team. */
    autoAssign: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("teams_workspace_name").on(t.workspaceId, sql`lower(${t.name})`)]
)

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid()
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.userId] })]
)

/* ───────────────────────────── Channels ───────────────────────────── */

export const inboxes = pgTable(
  "inboxes",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    channel: text({ enum: CHANNELS }).notNull(),
    /** Non-secret settings (widget look, email addresses, phone number id, …). */
    config: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    /** AES-256-GCM encrypted JSON with tokens and passwords; see lib/server/crypto. */
    secrets: text().notNull().default(""),
    /** Unguessable id used in public URLs: the widget snippet and webhook endpoints. */
    publicToken: text().notNull().unique(),
    autoAssign: boolean().notNull().default(true),
    teamId: uuid().references(() => teams.id, { onDelete: "set null" }),
    enabled: boolean().notNull().default(true),
    /** Channel-specific sync state, e.g. the last IMAP UID fetched. */
    syncState: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    lastError: text(),
    lastErrorAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("inboxes_workspace").on(t.workspaceId)]
)

/** Agents who can see an inbox's conversations and receive them via auto-assignment. */
export const inboxMembers = pgTable(
  "inbox_members",
  {
    inboxId: uuid()
      .notNull()
      .references(() => inboxes.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.inboxId, t.userId] })]
)

/* ───────────────────────────── Contacts ───────────────────────────── */

export const contacts = pgTable(
  "contacts",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull().default(""),
    email: text(),
    phone: text(),
    /** The customer's id in your own systems (set by imports, the API and verified website visitors). */
    identifier: text(),
    company: text().notNull().default(""),
    location: text().notNull().default(""),
    /** Remote profile picture (from Meta) or a stored file. */
    avatarUrl: text(),
    customAttributes: jsonb().$type<Record<string, string>>().notNull().default({}),
    blocked: boolean().notNull().default(false),
    lastActivityAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("contacts_workspace_activity").on(t.workspaceId, t.lastActivityAt),
    index("contacts_workspace_email").on(t.workspaceId, sql`lower(${t.email})`),
    index("contacts_workspace_phone").on(t.workspaceId, t.phone),
    uniqueIndex("contacts_workspace_identifier").on(t.workspaceId, t.identifier).where(sql`${t.identifier} is not null`),
  ]
)

/** How a contact is known on one channel: widget visitor id, email address, WhatsApp id, PSID, IGSID. */
export const contactIdentities = pgTable(
  "contact_identities",
  {
    id: id(),
    workspaceId: workspaceRef(),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    inboxId: uuid()
      .notNull()
      .references(() => inboxes.id, { onDelete: "cascade" }),
    sourceId: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("contact_identities_inbox_source").on(t.inboxId, t.sourceId), index("contact_identities_contact").on(t.contactId)]
)

export const contactNotes = pgTable(
  "contact_notes",
  {
    id: id(),
    workspaceId: workspaceRef(),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    authorId: uuid().references(() => users.id, { onDelete: "set null" }),
    body: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("contact_notes_contact").on(t.contactId, t.createdAt)]
)

/* ─────────────────────────── Conversations ─────────────────────────── */

export const slaPolicies = pgTable("sla_policies", {
  id: id(),
  workspaceId: workspaceRef(),
  name: text().notNull(),
  description: text().notNull().default(""),
  firstResponseMinutes: integer(),
  nextResponseMinutes: integer(),
  resolutionMinutes: integer(),
  businessHoursOnly: boolean().notNull().default(true),
  createdAt: createdAt(),
})

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    workspaceId: workspaceRef(),
    number: integer().notNull(),
    inboxId: uuid()
      .notNull()
      .references(() => inboxes.id, { onDelete: "cascade" }),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    contactIdentityId: uuid().references(() => contactIdentities.id, { onDelete: "set null" }),
    subject: text().notNull().default(""),
    status: text({ enum: CONVERSATION_STATUSES }).notNull().default("open"),
    snoozedUntil: time(),
    priority: text({ enum: PRIORITIES }).notNull().default("none"),
    assigneeId: uuid().references(() => users.id, { onDelete: "set null" }),
    teamId: uuid().references(() => teams.id, { onDelete: "set null" }),
    muted: boolean().notNull().default(false),
    /** Incoming messages since an agent last opened the conversation. */
    unreadCount: integer().notNull().default(0),
    lastMessageAt: time().notNull().defaultNow(),
    lastMessagePreview: text().notNull().default(""),
    /** Last message from the customer; WhatsApp/Messenger/Instagram only allow free replies within 24h of it. */
    lastIncomingAt: time(),
    /** When the customer started waiting for a reply; cleared when the team answers. */
    waitingSince: time(),
    firstReplyAt: time(),
    resolvedAt: time(),
    agentLastSeenAt: time(),
    contactLastSeenAt: time(),
    slaPolicyId: uuid().references(() => slaPolicies.id, { onDelete: "set null" }),
    firstResponseDueAt: time(),
    nextResponseDueAt: time(),
    resolutionDueAt: time(),
    slaBreachNotifiedAt: time(),
    csatSentAt: time(),
    /** Channel-specific context: email thread headers, widget page URL and browser, … */
    meta: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("conversations_workspace_number").on(t.workspaceId, t.number),
    index("conversations_workspace_status_last").on(t.workspaceId, t.status, t.lastMessageAt),
    index("conversations_workspace_assignee").on(t.workspaceId, t.assigneeId, t.status),
    index("conversations_contact").on(t.contactId, t.lastMessageAt),
    index("conversations_inbox").on(t.inboxId, t.status),
    index("conversations_snoozed").on(t.status, t.snoozedUntil),
  ]
)

export const messages = pgTable(
  "messages",
  {
    id: id(),
    workspaceId: workspaceRef(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    type: text({ enum: MESSAGE_TYPES }).notNull(),
    senderType: text({ enum: ["contact", "user", "system"] }).notNull(),
    /** Contact id or user id, depending on senderType. */
    senderId: uuid(),
    body: text().notNull().default(""),
    /** Sanitized HTML for email messages. */
    html: text(),
    /** Extra channel data: email headers, template, location, reaction, … */
    attributes: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    /** Id on the channel: WhatsApp wamid, Messenger mid, email Message-ID. */
    externalId: text(),
    status: text({ enum: MESSAGE_STATUSES }).notNull().default("sent"),
    error: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("messages_conversation_created").on(t.conversationId, t.createdAt),
    index("messages_workspace_external").on(t.workspaceId, t.externalId),
  ]
)

export const mentions = pgTable(
  "mentions",
  {
    id: id(),
    workspaceId: workspaceRef(),
    messageId: uuid()
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("mentions_user").on(t.userId, t.createdAt), index("mentions_conversation").on(t.conversationId)]
)

export const labels = pgTable(
  "labels",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    description: text().notNull().default(""),
    color: text().notNull().default("#64748b"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("labels_workspace_name").on(t.workspaceId, sql`lower(${t.name})`)]
)

export const conversationLabels = pgTable(
  "conversation_labels",
  {
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    labelId: uuid()
      .notNull()
      .references(() => labels.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.labelId] }), index("conversation_labels_label").on(t.labelId)]
)

export const cannedResponses = pgTable(
  "canned_responses",
  {
    id: id(),
    workspaceId: workspaceRef(),
    /** Typed after "/" in the composer. */
    shortCode: text().notNull(),
    content: text().notNull(),
    /** Shown as a one-tap chip under the composer. */
    pinned: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("canned_responses_workspace_code").on(t.workspaceId, sql`lower(${t.shortCode})`)]
)

/* ─────────────────────────────── Files ─────────────────────────────── */

export const files = pgTable(
  "files",
  {
    id: id(),
    workspaceId: workspaceRef(),
    messageId: uuid().references((): AnyPgColumn => messages.id, { onDelete: "cascade" }),
    kind: text({ enum: ["attachment", "avatar", "article"] }).notNull().default("attachment"),
    fileName: text().notNull(),
    contentType: text().notNull(),
    size: integer().notNull(),
    /** "db" keeps the bytes in file_blobs; "blob" keeps them in Vercel Blob (private). */
    storage: text({ enum: ["db", "blob"] }).notNull(),
    storageKey: text(),
    uploadedByUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    uploadedByContactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("files_message").on(t.messageId), index("files_workspace").on(t.workspaceId)]
)

export const fileBlobs = pgTable("file_blobs", {
  fileId: uuid()
    .primaryKey()
    .references(() => files.id, { onDelete: "cascade" }),
  data: bytea().notNull(),
})

/* ─────────────────────── Notifications & realtime ─────────────────────── */

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    workspaceId: workspaceRef(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text({ enum: NOTIFICATION_TYPES }).notNull(),
    conversationId: uuid().references(() => conversations.id, { onDelete: "cascade" }),
    actorUserId: uuid().references(() => users.id, { onDelete: "set null" }),
    title: text().notNull(),
    body: text().notNull().default(""),
    readAt: time(),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user").on(t.userId, t.createdAt)]
)

/**
 * Append-only event log that feeds the live streams. Every server instance tails it,
 * which is what lets live updates work across Vercel function instances.
 */
export const events = pgTable(
  "events",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    workspaceId: workspaceRef(),
    /** "agents", "user:<id>" or "contact:<id>". */
    audience: text().notNull(),
    type: text().notNull(),
    /** Inbox the event belongs to, so agents only receive events for inboxes they can see. */
    inboxId: uuid(),
    payload: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("events_workspace_id").on(t.workspaceId, t.id), index("events_created").on(t.createdAt)]
)

/* ───────────────────────────── Reporting ───────────────────────────── */

export const reportEvents = pgTable(
  "report_events",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text({ enum: ["first_response", "reply", "resolution"] }).notNull(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    inboxId: uuid().references(() => inboxes.id, { onDelete: "set null" }),
    userId: uuid().references(() => users.id, { onDelete: "set null" }),
    teamId: uuid().references(() => teams.id, { onDelete: "set null" }),
    /** Seconds, in calendar time and counting business hours only. */
    value: integer().notNull(),
    valueBusinessHours: integer().notNull(),
    startedAt: time().notNull(),
    endedAt: time().notNull(),
  },
  (t) => [index("report_events_workspace_name_ended").on(t.workspaceId, t.name, t.endedAt)]
)

export const csatResponses = pgTable(
  "csat_responses",
  {
    id: id(),
    workspaceId: workspaceRef(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    assigneeId: uuid().references(() => users.id, { onDelete: "set null" }),
    inboxId: uuid().references(() => inboxes.id, { onDelete: "set null" }),
    rating: integer().notNull(),
    comment: text().notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("csat_conversation").on(t.conversationId), index("csat_workspace_created").on(t.workspaceId, t.createdAt)]
)

/* ───────────────────────────── Automation ───────────────────────────── */

export const automationRules = pgTable(
  "automation_rules",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    description: text().notNull().default(""),
    event: text({ enum: ["conversation_created", "message_created", "conversation_updated", "conversation_resolved"] }).notNull(),
    conditions: jsonb().$type<unknown[]>().notNull().default([]),
    actions: jsonb().$type<unknown[]>().notNull().default([]),
    enabled: boolean().notNull().default(true),
    runCount: integer().notNull().default(0),
    lastRunAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("automation_rules_workspace_event").on(t.workspaceId, t.event)]
)

/** Named sets of actions an agent runs on a conversation in one click (Zendesk/Chatwoot macros). */
export const macros = pgTable(
  "macros",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    /** Personal macros belong to `ownerId`; shared ones are for the whole team and only admins change them. */
    visibility: text({ enum: ["personal", "shared"] }).notNull().default("personal"),
    ownerId: uuid().references(() => users.id, { onDelete: "cascade" }),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    actions: jsonb().$type<unknown[]>().notNull().default([]),
    runCount: integer().notNull().default(0),
    lastRunAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("macros_workspace").on(t.workspaceId)]
)

/** A person's saved conversation filters, shown as folders in the sidebar. */
export const savedViews = pgTable(
  "saved_views",
  {
    id: id(),
    workspaceId: workspaceRef(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    filters: jsonb().$type<Record<string, string>>().notNull().default({}),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("saved_views_user").on(t.workspaceId, t.userId)]
)

/* ──────────────────────── Integrations (API, webhooks) ──────────────────────── */

export const apiKeys = pgTable(
  "api_keys",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    /** First characters of the key, shown so people can tell keys apart. */
    prefix: text().notNull(),
    /** Last four characters, shown after the prefix (keys made before this column have none). */
    lastFour: text(),
    tokenHash: text().notNull().unique(),
    /** Per resource: "none", "read" or "write". Keys made before permissions existed have full access. */
    permissions: jsonb().$type<ApiKeyPermissions>().notNull().default(FULL_API_ACCESS),
    createdById: uuid().references(() => users.id, { onDelete: "set null" }),
    lastUsedAt: time(),
    lastUsedIp: text(),
    /** The key stops working after this; also set on a rolled key to end its grace period. */
    expiresAt: time(),
    /** The key that replaced this one when it was rolled. */
    replacedById: uuid().references((): AnyPgColumn => apiKeys.id, { onDelete: "set null" }),
    revokedAt: time(),
    createdAt: createdAt(),
  },
  (t) => [index("api_keys_workspace").on(t.workspaceId)]
)

/** Recent public API requests, so developers can see what their integration sent and got back. */
export const apiRequestLogs = pgTable(
  "api_request_logs",
  {
    id: id(),
    workspaceId: workspaceRef(),
    apiKeyId: uuid().references(() => apiKeys.id, { onDelete: "set null" }),
    requestId: text().notNull(),
    method: text().notNull(),
    path: text().notNull(),
    status: integer().notNull(),
    durationMs: integer().notNull(),
    ip: text(),
    errorCode: text(),
    createdAt: createdAt(),
  },
  (t) => [index("api_request_logs_workspace_created").on(t.workspaceId, t.createdAt), index("api_request_logs_request").on(t.requestId)]
)

/** Saved results of POST requests sent with an Idempotency-Key, so a retried request isn't done twice. */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: id(),
    workspaceId: workspaceRef(),
    apiKeyId: uuid()
      .notNull()
      .references(() => apiKeys.id, { onDelete: "cascade" }),
    key: text().notNull(),
    /** Method, path and body of the first request; a different request with the same key is refused. */
    requestHash: text().notNull(),
    responseStatus: integer(),
    responseBody: text(),
    createdAt: createdAt(),
    /** Null while the first request is still running. */
    completedAt: time(),
  },
  (t) => [uniqueIndex("idempotency_keys_key").on(t.apiKeyId, t.key), index("idempotency_keys_created").on(t.createdAt)]
)

export const webhooks = pgTable(
  "webhooks",
  {
    id: id(),
    workspaceId: workspaceRef(),
    url: text().notNull(),
    description: text().notNull().default(""),
    /** Encrypted signing secret. */
    secret: text().notNull(),
    /** After the secret is rolled, the old one also signs deliveries until this time. */
    previousSecret: text(),
    previousSecretExpiresAt: time(),
    events: jsonb().$type<string[]>().notNull().default([]),
    enabled: boolean().notNull().default(true),
    lastStatus: integer(),
    lastError: text(),
    lastDeliveredAt: time(),
    createdAt: createdAt(),
  },
  (t) => [index("webhooks_workspace").on(t.workspaceId)]
)

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: id(),
    workspaceId: workspaceRef(),
    webhookId: uuid()
      .notNull()
      .references(() => webhooks.id, { onDelete: "cascade" }),
    event: text().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    status: text({ enum: ["pending", "delivered", "failed"] }).notNull().default("pending"),
    attempts: integer().notNull().default(0),
    responseStatus: integer(),
    error: text(),
    nextAttemptAt: time().notNull().defaultNow(),
    createdAt: createdAt(),
    deliveredAt: time(),
  },
  (t) => [index("webhook_deliveries_pending").on(t.status, t.nextAttemptAt), index("webhook_deliveries_webhook").on(t.webhookId, t.createdAt)]
)

/* ───────────────────────────── Help center ───────────────────────────── */

export const kbCategories = pgTable(
  "kb_categories",
  {
    id: id(),
    workspaceId: workspaceRef(),
    name: text().notNull(),
    slug: text().notNull(),
    description: text().notNull().default(""),
    position: integer().notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("kb_categories_workspace_slug").on(t.workspaceId, t.slug)]
)

export const kbArticles = pgTable(
  "kb_articles",
  {
    id: id(),
    workspaceId: workspaceRef(),
    categoryId: uuid().references(() => kbCategories.id, { onDelete: "set null" }),
    title: text().notNull(),
    slug: text().notNull(),
    excerpt: text().notNull().default(""),
    /** Markdown. */
    body: text().notNull().default(""),
    status: text({ enum: ["draft", "published"] }).notNull().default("draft"),
    authorId: uuid().references(() => users.id, { onDelete: "set null" }),
    views: integer().notNull().default(0),
    helpfulYes: integer().notNull().default(0),
    helpfulNo: integer().notNull().default(0),
    position: integer().notNull().default(0),
    publishedAt: time(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("kb_articles_workspace_slug").on(t.workspaceId, t.slug),
    index("kb_articles_category").on(t.categoryId),
    // Full-text search; queries must use this exact expression to hit the index.
    index("kb_articles_search").using("gin", sql`to_tsvector('english', ${t.title} || ' ' || ${t.body})`),
  ]
)

/** "Was this page helpful?" answers from the public developer docs (/docs), with an optional comment. */
export const docsFeedback = pgTable(
  "docs_feedback",
  {
    id: id(),
    /** The page's path, e.g. /docs/api/conversations/list. */
    page: text().notNull(),
    helpful: boolean().notNull(),
    comment: text(),
    createdAt: createdAt(),
  },
  (t) => [index("docs_feedback_page").on(t.page, t.createdAt)]
)
