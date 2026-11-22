/**
 * The public API (app/api/v1) and its webhooks, described once. Change this whenever a route, a
 * serializer or a webhook payload changes. The examples live in ../examples.
 */
import { AVAILABILITY, CHANNELS, CONVERSATION_STATUSES, MESSAGE_STATUSES, MESSAGE_TYPES, PRIORITIES, ROLES } from "@/lib/shared/types"

import {
  EXAMPLE_IDS,
  exampleContact,
  exampleContactDetail,
  exampleContactList,
  exampleContactListItem,
  exampleConversation,
  exampleConversationList,
  exampleConversationSummary,
  exampleError,
  exampleEvents,
  exampleMessage,
  exampleMessages,
  exampleNewContact,
  exampleStartedConversation,
  exampleValidationError,
  exampleWorkspace,
  webhookEnvelope as envelopeExample,
} from "../examples"
import type { Endpoint, Field, Resource, Response as ApiResponse, Schema, WebhookEvent } from "./types"

/** One description, written as sentences on separate lines. */
const text = (...sentences: string[]) => sentences.join(" ")
/** A Markdown block, written line by line. */
const md = (...lines: string[]) => lines.join("\n")

const uuid = (name: string, description: string, extra: Partial<Field> = {}): Field => ({ name, type: "string", format: "uuid", description, ...extra })
const dateTime = (name: string, description: string, extra: Partial<Field> = {}): Field => ({ name, type: "string", format: "date-time", description, ...extra })

/** Response fields are always there (`null` when empty), so they're `required` unless a field says `required: false`. */
function present(fields: Field[]): Field[] {
  return fields.map((field) => ({
    required: true,
    ...field,
    ...(field.fields ? { fields: present(field.fields) } : {}),
    ...(field.items?.fields ? { items: { ...field.items, fields: present(field.items.fields) } } : {}),
  }))
}

const ACCESS_LEVELS = ["none", "read", "write"] as const
const SENDER_TYPES = ["contact", "user", "system"] as const
const WEBHOOK_EVENT_NAMES = [
  "conversation_created",
  "conversation_updated",
  "conversation_resolved",
  "message_created",
  "contact_created",
  "contact_updated",
  "csat_submitted",
  "ping",
] as const

/* ───────── Objects ───────── */

const workspaceFields: Field[] = [
  {
    name: "workspace",
    type: "object",
    description: "The workspace the key belongs to.",
    fields: [
      uuid("id", "The workspace's ID. Webhooks send it as `workspaceId`."),
      { name: "name", type: "string", description: "The workspace's name." },
      { name: "timezone", type: "string", description: "An IANA timezone, like `Africa/Nairobi`. Business hours and reports use it." },
    ],
  },
  {
    name: "apiKey",
    type: "object",
    description: "The key that made this request.",
    fields: [
      uuid("id", "The key's ID."),
      { name: "name", type: "string", description: "The name an admin gave the key. RelayDesk shows it on the replies, notes and changes the key makes." },
      {
        name: "permissions",
        type: "object",
        description: "What the key may do with each kind of data: `none`, `read` (`GET` requests) or `write` (everything).",
        fields: [
          { name: "contacts", type: "string", enum: ACCESS_LEVELS, description: "Access to [customers](/docs/api/contacts)." },
          {
            name: "conversations",
            type: "string",
            enum: ACCESS_LEVELS,
            description: "Access to [conversations](/docs/api/conversations) and their [messages](/docs/api/messages).",
          },
        ],
      },
      dateTime("expiresAt", "When the key stops working, or `null` if it doesn't expire.", { nullable: true }),
    ],
  },
  {
    name: "inboxes",
    type: "array",
    description: "Every inbox, oldest first. Start conversations in an email or WhatsApp inbox with its `id`.",
    items: {
      type: "object",
      fields: [
        uuid("id", "The inbox's ID."),
        { name: "name", type: "string", description: "The inbox's name, like “Support email”." },
        { name: "channel", type: "string", enum: CHANNELS, description: "Its channel. `widget` is the website chat." },
        { name: "enabled", type: "boolean", description: "`false` when an admin has turned the inbox off." },
      ],
    },
  },
  {
    name: "teammates",
    type: "array",
    description: "Everyone in the workspace, by name. Their `id` is what `assigneeId` and `authorId` take.",
    items: {
      type: "object",
      fields: [
        uuid("id", "The teammate's ID."),
        { name: "name", type: "string", description: "Their name." },
        { name: "email", type: "string", format: "email", description: "The email address they sign in with." },
        { name: "role", type: "string", enum: ROLES, description: "Admins see every inbox and manage settings; agents work in the inboxes they're added to." },
        { name: "availability", type: "string", enum: AVAILABILITY, description: "The availability they've set for themselves." },
      ],
    },
  },
  {
    name: "teams",
    type: "array",
    description: "Teams, by name. Their `id` is what `teamId` takes.",
    items: { type: "object", fields: [uuid("id", "The team's ID."), { name: "name", type: "string", description: "The team's name." }] },
  },
  {
    name: "labels",
    type: "array",
    description: "Labels, by name. [Update a conversation](/docs/api/conversations/update) takes their names or IDs.",
    items: {
      type: "object",
      fields: [
        uuid("id", "The label's ID."),
        { name: "name", type: "string", description: "The label's name. No two labels share one, whatever the case." },
        { name: "color", type: "string", description: "A hex color, like `#2563eb`." },
      ],
    },
  },
]

const conversationContactFields: Field[] = [
  uuid("id", "The customer's ID."),
  { name: "name", type: "string", description: "Their name. If they haven't given one: their email address, their phone number, or `Visitor`." },
  { name: "email", type: "string", format: "email", nullable: true, description: "Their email address." },
  { name: "phone", type: "string", format: "phone", nullable: true, description: "Their phone number." },
  { name: "avatarUrl", type: "string", format: "uri", nullable: true, description: "Their picture, when the channel shares one." },
]

const conversationSummaryFields: Field[] = [
  uuid("id", "The conversation's ID."),
  { name: "number", type: "integer", description: "The number your team sees, like #42. Every conversation endpoint takes it in place of the ID." },
  {
    name: "status",
    type: "string",
    enum: CONVERSATION_STATUSES,
    description: text(
      "`open`: needs your team. `pending`: waiting on the customer or someone else; their next message makes it `open` again.",
      "`snoozed`: out of the way until `snoozedUntil`, or until the customer writes.",
      "`resolved`: done. A reply in the same email thread reopens it; on chat channels, the customer's next message starts a new conversation."
    ),
  },
  { name: "priority", type: "string", enum: PRIORITIES, description: "`none` until someone sets one." },
  { name: "subject", type: "string", description: "The email subject. Empty for chats." },
  uuid("inboxId", "The inbox it's in."),
  { name: "channel", type: "string", enum: CHANNELS, description: "The inbox's channel. `widget` is the website chat." },
  {
    name: "contact",
    type: "object",
    description: "The customer, in short. [Get a customer](/docs/api/contacts/get) has the rest.",
    fields: conversationContactFields,
  },
  uuid("assigneeId", "The teammate it's assigned to, or `null`.", { nullable: true }),
  uuid("teamId", "The team it's assigned to, or `null`.", { nullable: true }),
  {
    name: "labelIds",
    type: "array",
    items: { type: "string", format: "uuid" },
    description: "The IDs of its labels. Their names and colors are in [Get the workspace](/docs/api/workspace/get).",
  },
  { name: "unreadCount", type: "integer", description: "Messages from the customer since a teammate last opened the conversation." },
  { name: "muted", type: "boolean", description: "Muted conversations aren't reopened by new messages and don't notify anyone." },
  dateTime("lastMessageAt", "When the latest message to or from the customer was sent. Notes and activity don't count."),
  {
    name: "lastMessagePreview",
    type: "string",
    description: "The start of that message, on one line and up to 160 characters. A message with only files shows as `📎 Attachment` or `📎 2 attachments`.",
  },
  dateTime("waitingSince", "When the customer started waiting for a reply, or `null` when they aren't waiting.", { nullable: true }),
  dateTime("snoozedUntil", "When a snoozed conversation comes back by itself. `null` unless it's snoozed until a set time.", { nullable: true }),
  dateTime(
    "slaDueAt",
    "The earliest SLA deadline still to be met, which may already have passed. `null` when there's none, and once the conversation is resolved.",
    { nullable: true }
  ),
  dateTime("createdAt", "When the conversation started."),
]

const conversationFields: Field[] = [
  ...conversationSummaryFields,
  {
    name: "contactSourceId",
    type: "string",
    nullable: true,
    description: text(
      "Who the customer is on this channel: their email address, their WhatsApp number (digits only) or, for someone with a WhatsApp",
      "[username](/docs/channels/whatsapp#usernames) whose number isn't shared, their business-scoped ID like `KE.13491208655302741918`,",
      "their Messenger or Instagram ID, or a website visitor's ID, which is `user:` and your ID once they're [verified](/docs/chat/identity-verification)."
    ),
  },
  {
    name: "identityStatus",
    type: "string",
    enum: ["verified", "unverified"],
    nullable: true,
    description: text(
      "Website chats: `verified` if your site vouched for the visitor with [identity verification](/docs/chat/identity-verification),",
      "`unverified` if the inbox uses it but this visitor wasn't vouched for. `null` otherwise."
    ),
  },
  dateTime("firstReplyAt", "When your team first replied, as a teammate or with an API key. Conversations your team started have it from the start.", {
    nullable: true,
  }),
  dateTime("resolvedAt", "When it was last resolved. Reopening it doesn't clear this.", { nullable: true }),
  dateTime("firstResponseDueAt", "SLA: when the first reply is due.", { nullable: true }),
  dateTime("nextResponseDueAt", "SLA: when the next reply is due, while the customer waits after your first reply.", { nullable: true }),
  dateTime("resolutionDueAt", "SLA: when it's due to be resolved.", { nullable: true }),
  uuid("slaPolicyId", "The SLA policy that set these deadlines, or `null`.", { nullable: true }),
  {
    name: "meta",
    type: "object",
    description: text(
      "What the channel told us, which varies. Website chats can have `pageUrl`, `pageTitle`, `referrer` and `browser`;",
      "emails sent with copies have `email.cc`; conversations your team started have `outbound: true`."
    ),
  },
  {
    name: "replyWindow",
    type: "object",
    description: text(
      "Whether a teammate can reply right now. WhatsApp, Messenger and Instagram only take replies for 24 hours after the customer's last message",
      "(7 days on Messenger and Instagram inboxes that use the human agent tag, for replies a person writes)."
    ),
    fields: [
      { name: "open", type: "boolean", description: "A teammate's reply can be sent now. Always `true` for website chat and email." },
      dateTime("endsAt", "When the window closes, or closed. `null` for website chat and email, and until the customer first writes.", { nullable: true }),
      { name: "reason", type: "string", nullable: true, description: "Why a reply can't be sent now, in plain words. `null` while the window is open." },
      { name: "templatesAllowed", type: "boolean", description: "`true` on WhatsApp, where an approved template can be sent even after the window closes." },
    ],
  },
  {
    name: "csat",
    type: "object",
    nullable: true,
    description: "The customer's answer to the satisfaction survey, once they've given one. They can change it while the survey is open.",
    fields: [
      { name: "rating", type: "integer", minimum: 1, maximum: 5, description: "From 1 (very unhappy) to 5 (very happy)." },
      { name: "comment", type: "string", description: "What they wrote, or `\"\"`." },
      dateTime("createdAt", "When they first answered."),
    ],
  },
]

const messageFields: Field[] = [
  uuid("id", "The message's ID."),
  uuid("conversationId", "The conversation it's in."),
  {
    name: "type",
    type: "string",
    enum: MESSAGE_TYPES,
    description: text(
      "`incoming`: from the customer. `outgoing`: to the customer, from your team, an API key or an automatic reply.",
      "`note`: an internal note the customer never sees. `activity`: a line about what happened, like “Wanjiru Kamau assigned this to Baraka Otieno”."
    ),
  },
  {
    name: "senderType",
    type: "string",
    enum: SENDER_TYPES,
    description: "`contact` (the customer), `user` (a teammate) or `system` (RelayDesk itself, an automation or an API key).",
  },
  {
    name: "sender",
    type: "object",
    nullable: true,
    description: "Who sent it. `null` when `senderType` is `system`.",
    fields: [
      uuid("id", "The customer's or teammate's ID."),
      { name: "name", type: "string", description: "Their name. A teammate who has left the workspace shows as “Former teammate”." },
      { name: "avatarUrl", type: "string", format: "uri", nullable: true, description: "Their picture, if there is one." },
    ],
  },
  {
    name: "body",
    type: "string",
    description: text(
      "The text. Emails have only the new part, without the quoted thread; WhatsApp templates have their preview.",
      "Mentions in notes look like `@[Name](mention:<teammate ID>)`."
    ),
  },
  { name: "html", type: "string", nullable: true, description: "Emails from the customer: the HTML version, with anything unsafe removed. `null` otherwise." },
  {
    name: "attributes",
    type: "object",
    description: text(
      "Extra details, which vary. Messages sent with an API key have `apiKey`, the key's name;",
      "WhatsApp templates have `template`; automatic messages have `automated: true`."
    ),
  },
  {
    name: "status",
    type: "string",
    enum: MESSAGE_STATUSES,
    description: text(
      "Replies are `pending` until they leave, then `sent`, `delivered` and `read` as the channel reports them, or `failed`.",
      "Not every channel reports every step. Customer messages are `delivered`; notes, activity and website chat replies are `sent`."
    ),
  },
  { name: "error", type: "string", nullable: true, description: "Why sending failed, in plain words. `null` unless `status` is `failed`." },
  { name: "attachments", type: "array", items: { type: "object", ref: "Attachment" }, description: "The files sent with it." },
  dateTime("createdAt", "When it was sent."),
]

const attachmentFields: Field[] = [
  uuid("id", "The file's ID."),
  { name: "fileName", type: "string", description: "The file's name." },
  { name: "contentType", type: "string", description: "Its MIME type, like `application/pdf`." },
  { name: "size", type: "integer", description: "Its size in bytes." },
  {
    name: "url",
    type: "string",
    format: "uri",
    description: "A signed link that downloads the file without an API key. Anyone who has the link can open the file, so keep it private.",
  },
]

const contactFields: Field[] = [
  uuid("id", "RelayDesk's ID for the customer."),
  { name: "name", type: "string", description: "Their name. If they haven't given one: their email address, their phone number, or `Visitor`." },
  { name: "email", type: "string", format: "email", nullable: true, description: "Their email address, in lower case." },
  { name: "phone", type: "string", format: "phone", nullable: true, description: "Their phone number: digits, with a `+` in front when it has a country code." },
  {
    name: "identifier",
    type: "string",
    nullable: true,
    description: text(
      "Your ID for the customer, from your own systems. No two customers share one.",
      "Website visitors signed in with [identity verification](/docs/chat/identity-verification) are matched to the customer with their ID."
    ),
  },
  { name: "company", type: "string", description: "Their company, or `\"\"`." },
  { name: "location", type: "string", description: "Where they are, or `\"\"`." },
  { name: "avatarUrl", type: "string", format: "uri", nullable: true, description: "Their picture, when the channel shares one." },
  {
    name: "customAttributes",
    type: "object",
    additionalProperties: "string",
    description: "Your own fields, as text: up to 30, with names up to 40 characters and values up to 500. Your team sees them on the customer's profile.",
  },
  {
    name: "blocked",
    type: "boolean",
    description: text(
      "Blocked customers' messages are kept, but don't reopen conversations, notify anyone or get automatic replies, and their new conversations start resolved.",
      "You can't start conversations with them."
    ),
  },
  dateTime("createdAt", "When they were added."),
  dateTime("lastActivityAt", "When they last wrote to you; your team starting a conversation with them can update it too. `null` if neither has happened.", {
    nullable: true,
  }),
]

const errorFields: Field[] = [
  {
    name: "error",
    type: "string",
    description: "What went wrong, in plain words, often with how to fix it. Log it or show it to a developer, but don't match on it: the wording can change.",
  },
  { name: "code", type: "string", description: "A stable, machine-readable reason, like `not_found`. Branch on this; see [Errors](/docs/api/errors)." },
  {
    name: "fields",
    type: "object",
    required: false,
    additionalProperties: "string",
    description: "Only when the problem is with something you sent: a message for each field or parameter that needs attention, by name.",
  },
  { name: "requestId", type: "string", description: "This request's ID, also in the `Request-Id` header. Quote it when you ask for help." },
]

const objects: Schema[] = [
  {
    name: "Workspace",
    description: "The workspace an API key belongs to, the key's permissions and expiry, and the inboxes, teammates, teams and labels whose IDs other endpoints take.",
    fields: workspaceFields,
    example: exampleWorkspace,
  },
  {
    name: "Conversation",
    description: text(
      "One thread with one customer, on one channel: a website chat, an email thread, a WhatsApp chat.",
      "Getting, starting or updating a conversation returns the whole object; lists return the fields down to `createdAt`."
    ),
    fields: conversationFields,
    example: exampleConversation,
  },
  {
    name: "ConversationSummary",
    description: "A conversation as [List conversations](/docs/api/conversations/list) returns it: the fields of the whole conversation down to `createdAt`.",
    fields: conversationSummaryFields,
    example: exampleConversationSummary,
  },
  {
    name: "Message",
    description: "Anything in a conversation: a message from the customer, a reply, an internal note or an activity line.",
    fields: messageFields,
    example: exampleMessage,
  },
  {
    name: "Attachment",
    description: "A file sent with a message.",
    fields: attachmentFields,
    example: exampleMessages.items[0].attachments[0],
  },
  {
    name: "Contact",
    description: "A customer: a person who has talked to you, or whom you've added. The API calls customers contacts.",
    fields: contactFields,
    example: exampleContact,
  },
  {
    name: "ContactListItem",
    description: "A customer as [List customers](/docs/api/contacts/list) returns them: the customer object, and how many conversations they've had.",
    fields: [
      ...contactFields,
      { name: "conversationCount", type: "integer", description: "How many conversations they've had." },
      { name: "openCount", type: "integer", description: "How many of those aren't resolved." },
    ],
    example: exampleContactListItem,
  },
  {
    name: "ContactDetail",
    description: "A customer with everything their profile in RelayDesk shows, as [Get a customer](/docs/api/contacts/get) returns it.",
    fields: [
      { name: "contact", type: "object", ref: "Contact", description: "The customer." },
      {
        name: "channels",
        type: "array",
        description: "Where they've talked to you: one entry for each identity an inbox knows them by, like an email address or a website visitor.",
        items: {
          type: "object",
          fields: [
            uuid("inboxId", "The inbox."),
            { name: "inboxName", type: "string", description: "The inbox's name." },
            { name: "channel", type: "string", enum: CHANNELS, description: "The inbox's channel." },
            {
              name: "handle",
              type: "string",
              nullable: true,
              description: "Their email address or WhatsApp number there. `null` on other channels, and on WhatsApp for someone whose number Meta doesn't share.",
            },
            { name: "verified", type: "boolean", description: "Website chat: `true` if your site vouched for them with identity verification." },
          ],
        },
      },
      {
        name: "stats",
        type: "object",
        description: "Numbers from their history with you.",
        fields: [
          { name: "conversations", type: "integer", description: "How many conversations they've had." },
          { name: "open", type: "integer", description: "How many of those aren't resolved." },
          {
            name: "csatAverage",
            type: "number",
            nullable: true,
            description: "Their average satisfaction rating, from 1 to 5, to one decimal place. `null` if they've never rated you.",
          },
          { name: "csatScore", type: "integer", nullable: true, description: "The percentage of their ratings that were 4 or 5. `null` if they've never rated you." },
          { name: "csatCount", type: "integer", description: "How many ratings they've given." },
          {
            name: "avgFirstResponse",
            type: "integer",
            nullable: true,
            description: "How long your team took to reply first, on average over their conversations, in seconds. `null` before any first reply.",
          },
        ],
      },
      {
        name: "conversations",
        type: "array",
        description: "Their 25 most recent conversations, latest message first, in short.",
        items: {
          type: "object",
          fields: [
            uuid("id", "The conversation's ID."),
            { name: "number", type: "integer", description: "Its number, like 42." },
            { name: "status", type: "string", enum: CONVERSATION_STATUSES, description: "Its status." },
            uuid("inboxId", "The inbox it's in."),
            { name: "channel", type: "string", enum: CHANNELS, description: "The inbox's channel." },
            { name: "subject", type: "string", description: "The email subject. Empty for chats." },
            dateTime("lastMessageAt", "When the latest message to or from the customer was sent."),
            { name: "lastMessagePreview", type: "string", description: "The start of that message." },
            uuid("assigneeId", "The teammate it's assigned to, or `null`.", { nullable: true }),
          ],
        },
      },
      {
        name: "notes",
        type: "array",
        description: "Notes your team left on their profile, newest first: up to 100.",
        items: {
          type: "object",
          fields: [
            uuid("id", "The note's ID."),
            { name: "body", type: "string", description: "The note." },
            {
              name: "author",
              type: "object",
              nullable: true,
              description: "The teammate who wrote it. `null` if their account no longer exists.",
              fields: [
                uuid("id", "Their ID."),
                { name: "name", type: "string", description: "Their name." },
                { name: "avatarUrl", type: "string", format: "uri", nullable: true, description: "Their picture, if they have one." },
              ],
            },
            dateTime("createdAt", "When it was written."),
          ],
        },
      },
      {
        name: "possibleDuplicates",
        type: "array",
        description: "Up to 5 other customers with the same email address or phone number, who may be the same person. Your team can merge them in RelayDesk.",
        items: {
          type: "object",
          fields: [
            uuid("id", "The other customer's ID."),
            { name: "name", type: "string", description: "Their name, or their email address, phone number or `Visitor`." },
            { name: "email", type: "string", format: "email", nullable: true, description: "Their email address." },
            { name: "phone", type: "string", format: "phone", nullable: true, description: "Their phone number." },
          ],
        },
      },
    ],
    example: exampleContactDetail,
  },
  {
    name: "DeletedContact",
    description: "The answer to [Delete a customer](/docs/api/contacts/delete).",
    fields: [{ name: "deleted", type: "boolean", description: "Always `true`." }],
    example: { deleted: true },
  },
  {
    name: "Error",
    description: "The body of every failed request. See [Errors](/docs/api/errors).",
    fields: errorFields,
    example: exampleError,
  },
  {
    name: "ValidationError",
    description: "An error about what you sent, with a message for each field that needs attention.",
    fields: [
      {
        name: "error",
        type: "string",
        description: "Usually “Some fields need attention.” For a single problem, like an email address another customer has, a sentence about it.",
      },
      { name: "code", type: "string", enum: ["validation_failed"], description: "Always `validation_failed`." },
      {
        name: "fields",
        type: "object",
        additionalProperties: "string",
        description: text(
          "A message for each field or query parameter that needs attention, by name. Nested fields are reported under the top-level one,",
          "like `from` for `from.email`. `PATCH` endpoints also list fields they don't know."
        ),
      },
      { name: "requestId", type: "string", description: "This request's ID, also in the `Request-Id` header. Quote it when you ask for help." },
    ],
    example: exampleValidationError,
  },
]

/** Every object the API returns, by name. */
export const schemas: Record<string, Schema> = Object.fromEntries(objects.map((schema) => [schema.name, { ...schema, fields: present(schema.fields) }]))

/* ───────── Resources ───────── */

export const resources: Resource[] = [
  {
    id: "workspace",
    title: "Workspace",
    href: "/docs/api/workspace",
    description: text(
      "One call that tells you which workspace a key belongs to and what the key may do, and lists the inboxes, teammates, teams and labels",
      "whose IDs the other endpoints take."
    ),
    object: "Workspace",
  },
  {
    id: "conversations",
    title: "Conversations",
    href: "/docs/api/conversations",
    description: md(
      "A conversation is one thread with one customer, on one channel: a website chat, an email thread, a WhatsApp chat. Find them, start them,",
      "and change their status, assignee, team, priority and labels.",
      "",
      "Every conversation endpoint takes the conversation's ID or its number, the #42 your team sees: `/conversations/42` works.",
      "Lists return the fields down to `createdAt`; getting, starting or updating a conversation returns the whole object."
    ),
    object: "Conversation",
  },
  {
    id: "messages",
    title: "Messages",
    href: "/docs/api/messages",
    description: text(
      "Messages are everything in a conversation: what the customer wrote, your team's replies, internal notes, and activity lines that record",
      "what happened. Read them, reply to the customer, or leave a note for your team."
    ),
    object: "Message",
  },
  {
    id: "contacts",
    title: "Customers",
    href: "/docs/api/contacts",
    description: md(
      "A customer is a person who has talked to you, or whom you've added. Keep their profiles in step with your own systems, with your own IDs",
      "and fields.",
      "",
      "The API calls customers contacts, in its paths and webhook events. A person's conversations on different channels belong to one customer",
      "when RelayDesk can tell they're the same person: by email address, phone number or [your own ID](/docs/chat/identity-verification).",
      "Your team can merge the rest."
    ),
    object: "Contact",
  },
]

/* ───────── Endpoints ───────── */

interface ErrorBody {
  error: string
  code: string
  fields?: Record<string, string>
  requestId: string
}

const failure = (status: number, description: string, body: ErrorBody): ApiResponse => ({
  status,
  description,
  schema: body.code === "validation_failed" ? "ValidationError" : "Error",
  example: body,
})

const notAllowed = (access: "read" | "write", resource: "conversations" | "contacts", requestId: string) => {
  const verb = access === "read" ? "read" : "change"
  const level = access === "read" ? "Read" : "Write"
  return failure(403, `The key can't ${verb} ${resource}`, {
    error: `This API key can't ${verb} ${resource}. An admin can give it ${level} access to ${resource} in Settings → API & webhooks.`,
    code: "insufficient_permissions",
    requestId,
  })
}

const conversationNotFound = (requestId: string) =>
  failure(404, "There's no conversation with that ID or number", { error: "That conversation wasn't found.", code: "not_found", requestId })

const contactNotFound = (requestId: string) => failure(404, "There's no customer with that ID", { error: "That customer wasn't found.", code: "not_found", requestId })

const rateLimited = (requestId: string) =>
  failure(429, "The key made too many requests this minute", {
    error: "Too many requests: each API key can make 300 a minute. Try again in 17 seconds.",
    code: "rate_limited",
    requestId,
  })

const conversationIdParam: Field = { name: "id", type: "string", required: true, example: "42", description: "The conversation's ID, or its number, like `42`." }
const contactIdParam: Field = uuid("id", "The customer's ID.", { required: true, example: EXAMPLE_IDS.amina })

const idempotencyHeader: Field = {
  name: "Idempotency-Key",
  type: "string",
  minLength: 1,
  maxLength: 255,
  example: "8f14e45f-ceea-467a-9575-6f0c8a2d1b3e",
  description: text(
    "A value you make up for this one operation, like a UUID: up to 255 printable ASCII characters, without spaces.",
    "A retry with the same key gets the first response back instead of doing it again. See [Idempotent requests](/docs/api/idempotency)."
  ),
}

const pageParams: Field[] = [
  { name: "page", type: "integer", minimum: 1, maximum: 10000, default: 1, description: "Which page, starting at 1." },
  { name: "pageSize", type: "integer", minimum: 1, maximum: 100, default: 25, description: "How many items each page has." },
]

const templateField: Field = {
  name: "template",
  type: "object",
  description: "An approved WhatsApp message template.",
  fields: [
    { name: "name", type: "string", required: true, minLength: 1, maxLength: 512, example: "order_update", description: "The template's name, as approved in WhatsApp Manager." },
    { name: "language", type: "string", required: true, minLength: 2, maxLength: 15, example: "en", description: "Its language code, like `en` or `en_US`." },
    {
      name: "params",
      type: "array",
      items: { type: "string" },
      example: ["Amina", "KE-1042"],
      description: "Values for the placeholders in the template's body, in order: up to 20, each up to 1,024 characters.",
    },
    {
      name: "preview",
      type: "string",
      required: true,
      maxLength: 4096,
      example: "Hi Amina, your order KE-1042 is on its way.",
      description: "The text with the values filled in. It becomes the message's `body`, which is what your team sees in the conversation.",
    },
  ],
}

const outgoingExample = {
  inboxId: EXAMPLE_IDS.emailInbox,
  to: "amina@example.com",
  name: "Amina Hassan",
  subject: "Your order KE-1042",
  body: "Hi Amina, your order is packed and leaves our roastery tomorrow.",
}

const incomingExample = {
  direction: "incoming",
  inboxId: EXAMPLE_IDS.emailInbox,
  from: { email: "amina@example.com", name: "Amina Hassan" },
  subject: "Wholesale prices",
  body: "Hello, do you sell 5 kg bags to cafés?",
}

const conversationPatchExample = { priority: "high", assigneeId: EXAMPLE_IDS.wanjiru, labels: ["vip"] }

const replyExample = { body: exampleMessage.body, authorId: EXAMPLE_IDS.wanjiru, status: "resolved" }

const newContactExample = {
  name: "Nadia Odera",
  email: "nadia.odera@example.com",
  phone: "+254 722 118 095",
  identifier: "5307",
  company: "Savanna Co-working",
  customAttributes: { plan: "retail" },
}

const contactPatchExample = { company: "Kahawa Roasters", customAttributes: { plan: "wholesale", accountManager: "Baraka" } }

export const endpoints: Endpoint[] = [
  {
    id: "workspace.get",
    href: "/docs/api/workspace/get",
    resource: "workspace",
    title: "Get the workspace",
    method: "GET",
    path: "",
    summary: "Check a key, and get the IDs of your inboxes, teammates, teams and labels.",
    description: md(
      "Returns the workspace the key belongs to, the key's permissions and expiry, and the inboxes, teammates, teams and labels whose IDs other",
      "endpoints take: the `inboxId` to start a conversation in, a teammate for `assigneeId` or `authorId`, a label.",
      "",
      "Any valid key can call it, whatever its permissions, so it's also the way to check that a key works. These things change rarely, so it's fine",
      "to cache the answer for a few minutes."
    ),
    permission: { resource: null, access: "read" },
    responses: [
      { status: 200, description: "The workspace, the key, and the IDs other endpoints take", schema: "Workspace", example: exampleWorkspace },
      failure(401, "The key doesn't exist", {
        error: "This API key doesn't exist. Check that you copied all of it.",
        code: "invalid_api_key",
        requestId: "req_4kPz9QmT2vWx7LcN0bRe",
      }),
      rateLimited("req_1hB8wXc0sQe2TzK9mUaD"),
    ],
    sample: {},
  },
  {
    id: "conversations.list",
    href: "/docs/api/conversations/list",
    resource: "conversations",
    title: "List conversations",
    method: "GET",
    path: "/conversations",
    summary: "Find conversations by status, inbox, team, label, priority or text.",
    description: text(
      "Conversations that match every filter you give, as a [page](/docs/api/pagination) of summaries: the conversation's fields down to `createdAt`.",
      "[Get a conversation](/docs/api/conversations/get) returns the rest."
    ),
    permission: { resource: "conversations", access: "read" },
    query: [
      {
        name: "status",
        type: "string",
        enum: [...CONVERSATION_STATUSES, "all"],
        default: "all",
        example: "open",
        description: "Only conversations with this status, or `all`.",
      },
      { name: "view", type: "string", enum: ["all", "unassigned"], default: "all", description: "`unassigned` for conversations nobody is assigned to." },
      uuid("inbox", "Only conversations in this inbox."),
      uuid("team", "Only conversations assigned to this team."),
      uuid("label", "Only conversations with this label. Takes the label's ID."),
      { name: "priority", type: "string", enum: PRIORITIES, description: "Only conversations with this priority." },
      {
        name: "q",
        type: "string",
        maxLength: 200,
        description: text(
          "Search the subject, the customer's name, email address and phone number, and the text of messages and notes.",
          "`42` or `#42` also finds conversation 42."
        ),
      },
      {
        name: "sort",
        type: "string",
        enum: ["newest", "oldest", "waiting", "priority"],
        default: "newest",
        example: "waiting",
        description: text(
          "`newest` or `oldest` by latest message; `waiting` for the customers who have waited longest first;",
          "`priority` for the most urgent first, then the newest."
        ),
      },
      ...pageParams,
    ],
    responses: [
      { status: 200, description: "A page of conversations", schema: "ConversationSummary", list: "page", example: exampleConversationList },
      failure(400, "A parameter isn't valid", {
        error: "Some fields need attention.",
        code: "validation_failed",
        fields: { pageSize: "Too big: expected number to be <=100" },
        requestId: "req_8sGd3HjK5nVq1ZtY6uXa",
      }),
      notAllowed("read", "conversations", "req_2WcE7rTb9LmQ4xKp0SfH"),
      rateLimited("req_5DqW8nLc2RvK7xTb4HmZ"),
    ],
    errors: [
      {
        status: 400,
        code: "validation_failed",
        when: text(
          "A parameter isn't valid: an unknown `status`, `view`, `priority` or `sort`, an `inbox`, `team` or `label` that isn't a UUID,",
          "or a `page` or `pageSize` out of range."
        ),
      },
    ],
    sample: { query: { status: "open", sort: "waiting" } },
    notes: md(
      "### Filters",
      "",
      "Filters combine: `status=open&inbox=…&label=…` finds open conversations in that inbox with that label. An ID that matches nothing gives an",
      "empty page, not an error. Parameters the endpoint doesn't know are ignored.",
      "",
      "Lists can shift while you page through them, as new messages arrive; see [Pagination](/docs/api/pagination)."
    ),
  },
  {
    id: "conversations.create",
    href: "/docs/api/conversations/create",
    resource: "conversations",
    title: "Start a conversation",
    method: "POST",
    path: "/conversations",
    summary: "Email a customer or send them a WhatsApp template, or add a message they sent you somewhere else.",
    description: md(
      "Starts a conversation, in one of two ways:",
      "",
      "- **Outgoing:** you write first, with an email from an email inbox or an approved template from a WhatsApp inbox. Website chat, Messenger and",
      "  Instagram conversations can't be started this way, since the customer has to write first.",
      "- **Incoming:** the customer wrote to you somewhere else, like a form on your site. Send `\"direction\": \"incoming\"` and the conversation arrives",
      "  in an email inbox as if they'd emailed you. Your team's replies go to their email address.",
      "",
      "The customer is found by their email address or phone number, and added if they're new. Returns the new conversation."
    ),
    permission: { resource: "conversations", access: "write" },
    headers: [idempotencyHeader],
    body: {
      variants: [
        {
          title: "Outgoing message",
          description: "You write first: an email from an email inbox, or an approved template from a WhatsApp inbox.",
          fields: [
            { name: "direction", type: "string", enum: ["outgoing"], default: "outgoing", description: "Leave it out, or send `outgoing`." },
            uuid("inboxId", "An email or WhatsApp inbox, turned on.", { required: true, example: EXAMPLE_IDS.emailInbox }),
            {
              name: "to",
              type: "string",
              required: true,
              minLength: 3,
              maxLength: 200,
              example: "amina@example.com",
              description: "An email address, or for WhatsApp, a phone number with its country code, like `+254712345678`.",
            },
            { name: "name", type: "string", maxLength: 120, example: "Amina Hassan", description: "The customer's name, for when they're new to you." },
            { name: "subject", type: "string", maxLength: 250, default: "", example: "Your order KE-1042", description: "The email's subject. Required for email." },
            {
              name: "body",
              type: "string",
              maxLength: 20000,
              default: "",
              example: outgoingExample.body,
              description: "The message. Required for email; with a WhatsApp `template`, the template's `preview` is used instead.",
            },
            { ...templateField, description: "WhatsApp inboxes only, where it's required: WhatsApp only lets businesses write first with an approved template." },
            uuid(
              "authorId",
              text(
                "Send it as this teammate, who must be able to work in the inbox; the conversation is assigned to them.",
                "Without it, the key sends it and nobody is assigned."
              ),
              { example: EXAMPLE_IDS.wanjiru }
            ),
          ],
          example: outgoingExample,
        },
        {
          title: "Incoming message",
          description: text(
            "The customer wrote to you somewhere else, like a contact form. The conversation arrives in an email inbox as if they'd emailed you,",
            "and your team's replies go to their email address."
          ),
          fields: [
            { name: "direction", type: "string", required: true, enum: ["incoming"], description: "`incoming`." },
            uuid("inboxId", "An email inbox, turned on. Replies are sent from it.", { required: true, example: EXAMPLE_IDS.emailInbox }),
            {
              name: "from",
              type: "object",
              required: true,
              description: "The customer.",
              fields: [
                {
                  name: "email",
                  type: "string",
                  format: "email",
                  required: true,
                  maxLength: 200,
                  example: "amina@example.com",
                  description: "Their email address. Your team's replies go there.",
                },
                { name: "name", type: "string", maxLength: 120, example: "Amina Hassan", description: "Their name, for when they're new to you." },
              ],
            },
            { name: "subject", type: "string", maxLength: 250, default: "", example: "Wholesale prices", description: "The subject. Without one, it's “(no subject)”." },
            { name: "body", type: "string", required: true, minLength: 1, maxLength: 50000, example: incomingExample.body, description: "What they wrote." },
          ],
          example: incomingExample,
        },
      ],
    },
    responses: [
      { status: 201, description: "The new conversation", schema: "Conversation", example: exampleStartedConversation },
      failure(400, "An email without a subject", {
        error: "Add a subject.",
        code: "validation_failed",
        fields: { subject: "Required for email." },
        requestId: "req_6NvB1yHq8DzR3gMk5JtL",
      }),
      notAllowed("write", "conversations", "req_9TxF4aLs2PwK7cVn1QeZ"),
      failure(404, "There's no inbox with that ID", { error: "That inbox wasn't found.", code: "not_found", requestId: "req_3MbR8uJd6YkT1hXq9WcN" }),
      failure(422, "The Idempotency-Key was used for a different request", {
        error: "This Idempotency-Key was already used for a different request. Use a new key for each new request.",
        code: "idempotency_key_reused",
        requestId: "req_7QfL2nZx5BvH9sKd4RtG",
      }),
    ],
    errors: [
      { status: 400, code: "invalid_json", when: "The body isn't valid JSON." },
      { status: 400, code: "validation_failed", when: "A field is missing or invalid. For an email inbox, `subject` and `body` are required." },
      { status: 400, code: "validation_failed", when: "`to` isn't an email address, or for WhatsApp, has fewer than 8 digits." },
      { status: 400, code: "validation_failed", when: "There's a `template`, but the inbox isn't WhatsApp." },
      { status: 400, code: "bad_request", when: "A WhatsApp inbox, but no `template`." },
      { status: 400, code: "bad_request", when: "The inbox's channel can't be used: outgoing needs email or WhatsApp, incoming needs email." },
      { status: 400, code: "bad_request", when: "The inbox is turned off." },
      { status: 400, code: "bad_request", when: "Outgoing: the customer is blocked." },
      { status: 400, code: "unknown_author", when: "`authorId` isn't a teammate in this workspace." },
      { status: 400, code: "author_without_access", when: "The teammate in `authorId` can't work in this inbox." },
      { status: 404, code: "not_found", when: "There's no inbox with that `inboxId` in your workspace." },
    ],
    sample: { body: outgoingExample },
    notes: md(
      "### What happens next",
      "",
      "The email or template is sent after the response. [List messages](/docs/api/messages/list) shows how it went: the message's `status` becomes",
      "`failed`, with an `error`, if it couldn't be sent. An outgoing conversation starts `open`, assigned to the teammate in `authorId`, or to nobody.",
      "",
      "An incoming conversation is handled like a new email from the customer: auto-assignment, notifications and automations apply, and so do",
      "your greeting and away message, if they're on, which go to the customer by email.",
      "",
      "### Webhooks",
      "",
      "You get `conversation_created` and a `message_created` for the first message, and `contact_created` if the customer is new.",
      "",
      "> [!TIP]",
      "> Send an [Idempotency-Key](/docs/api/idempotency), so a retry after a timeout can't email the customer twice."
    ),
  },
  {
    id: "conversations.get",
    href: "/docs/api/conversations/get",
    resource: "conversations",
    title: "Get a conversation",
    method: "GET",
    path: "/conversations/{id}",
    summary: "Get a conversation by its ID or its number.",
    description: text(
      "The whole conversation. `{id}` can be the conversation's ID or its number.",
      "Its messages are at [List messages](/docs/api/messages/list)."
    ),
    permission: { resource: "conversations", access: "read" },
    pathParams: [conversationIdParam],
    responses: [
      { status: 200, description: "The conversation", schema: "Conversation", example: exampleConversation },
      notAllowed("read", "conversations", "req_5JhW9eCk3TnB8mXr2LpV"),
      failure(404, "There's no conversation with that ID or number", exampleError),
    ],
    errors: [{ status: 404, code: "not_found", when: "There's no conversation with that ID or number in your workspace." }],
    sample: { pathParams: { id: "42" } },
  },
  {
    id: "conversations.update",
    href: "/docs/api/conversations/update",
    resource: "conversations",
    title: "Update a conversation",
    method: "PATCH",
    path: "/conversations/{id}",
    summary: "Change a conversation's status, assignee, team, priority or labels, or snooze it.",
    description: text(
      "Send only what you want to change. Each change is recorded in the conversation's activity, as made by the key or by the teammate in `authorId`,",
      "and sends a [conversation_updated](/docs/webhooks/events/conversation-updated) webhook,",
      "or [conversation_resolved](/docs/webhooks/events/conversation-resolved) when it resolves the conversation.",
      "Values the conversation already has change nothing. Returns the updated conversation."
    ),
    permission: { resource: "conversations", access: "write" },
    pathParams: [conversationIdParam],
    body: {
      fields: [
        { name: "status", type: "string", enum: CONVERSATION_STATUSES, example: "resolved", description: "The new status. To snooze until a set time, send `snoozedUntil` too." },
        dateTime(
          "snoozedUntil",
          text(
            "With `\"status\": \"snoozed\"`: when it comes back, at least a minute from now and with a timezone.",
            "Leave it out, or send `null`, to snooze until the customer writes. On its own, it's ignored."
          ),
          { nullable: true, example: "2026-11-24T09:00:00+03:00" }
        ),
        { name: "priority", type: "string", enum: PRIORITIES, example: "high", description: "The new priority. `none` removes it." },
        uuid("assigneeId", "A teammate who can work in the conversation's inbox (admins always can), or `null` to unassign it.", {
          nullable: true,
          example: EXAMPLE_IDS.wanjiru,
        }),
        uuid("teamId", "A team, or `null` to take it off its team.", { nullable: true, example: EXAMPLE_IDS.billing }),
        {
          name: "labels",
          type: "array",
          items: { type: "string" },
          example: ["vip"],
          description: text(
            "The conversation's labels, by name (in any case) or ID: up to 50, and each must already exist.",
            "This replaces its labels, so send `[]` to remove them all."
          ),
        },
        uuid("authorId", "Make the change as this teammate, who must be able to work in the conversation's inbox. Without it, it's shown as made by the key.", {
          example: EXAMPLE_IDS.wanjiru,
        }),
      ],
      example: conversationPatchExample,
    },
    responses: [
      { status: 200, description: "The updated conversation", schema: "Conversation", example: exampleConversation },
      failure(400, "A label that doesn't exist", {
        error: "There's no label called “urgent”. Create it in Settings → Labels first.",
        code: "validation_failed",
        fields: { labels: "Unknown label." },
        requestId: "req_0ZqT6gVy1RkM4wNb8HsD",
      }),
      notAllowed("write", "conversations", "req_4GtN7pXc2KfW9bQz5LmR"),
      conversationNotFound("req_1YcM5hKt8WqL3zRb6NfG"),
    ],
    errors: [
      { status: 400, code: "invalid_json", when: "The body isn't valid JSON." },
      {
        status: 400,
        code: "validation_failed",
        when: "A field is invalid or unknown (like `muted`), or `snoozedUntil` isn't a date and time with a timezone.",
      },
      { status: 400, code: "validation_failed", when: "A name or ID in `labels` doesn't match a label." },
      { status: 400, code: "bad_request", when: "Snoozing until less than a minute from now." },
      { status: 400, code: "bad_request", when: "`assigneeId` isn't a teammate, or the teammate can't work in the conversation's inbox." },
      { status: 400, code: "bad_request", when: "`teamId` isn't a team in your workspace." },
      { status: 400, code: "unknown_author", when: "`authorId` isn't a teammate in this workspace." },
      { status: 400, code: "author_without_access", when: "The teammate in `authorId` can't work in the conversation's inbox." },
      { status: 404, code: "not_found", when: "There's no conversation with that ID or number in your workspace." },
    ],
    sample: { pathParams: { id: "42" }, body: conversationPatchExample },
    notes: md(
      "### Snoozing",
      "",
      "Send `\"status\": \"snoozed\"` with a `snoozedUntil`, like `2026-11-24T09:00:00+03:00`, to snooze until then. When the time comes, the",
      "conversation reopens and you get `conversation_updated`. Leave `snoozedUntil` out to snooze until the customer writes. A message from the",
      "customer ends a snooze early, unless the conversation is muted.",
      "",
      "### Labels",
      "",
      "`labels` sets the whole list, so include the labels you want to keep. Label changes come in a `conversation_updated` of their own,",
      "with `changes: [\"labels\"]`.",
      "",
      "### Assignment",
      "",
      "Reopening a conversation nobody is assigned to, or moving an open, unassigned one to a team, lets auto-assignment pick a teammate, if",
      "it's on. Send `assigneeId` as well to choose yourself.",
      "",
      "### Resolving",
      "",
      "If satisfaction surveys are on and your team has replied, resolving a conversation sends the customer the survey a little later, once per",
      "conversation."
    ),
  },
  {
    id: "messages.list",
    href: "/docs/api/messages/list",
    resource: "messages",
    title: "List messages",
    method: "GET",
    path: "/conversations/{id}/messages",
    summary: "Read a conversation's messages, notes and activity.",
    description: md(
      "The conversation's newest messages, in the order they were sent, with its notes and activity lines.",
      "",
      "`hasMore` is `true` when there are older messages: ask again with `before` set to the first message's ID. See",
      "[Pagination](/docs/api/pagination)."
    ),
    permission: { resource: "conversations", access: "read" },
    pathParams: [conversationIdParam],
    query: [
      { name: "limit", type: "integer", minimum: 1, maximum: 200, default: 60, example: 50, description: "How many messages to return." },
      uuid("before", "The ID of a message in this conversation: you get the messages before it.", { example: EXAMPLE_IDS.message1 }),
    ],
    responses: [
      { status: 200, description: "The newest messages, oldest first", schema: "Message", list: "cursor", example: exampleMessages },
      failure(400, "`limit` is out of range", {
        error: "Some fields need attention.",
        code: "validation_failed",
        fields: { limit: "Use a whole number from 1 to 200." },
        requestId: "req_6PwX2jQd9TbN4kVr1ZsH",
      }),
      notAllowed("read", "conversations", "req_2LdV8nRq5XwJ3tKb9GcM"),
      conversationNotFound("req_9HsQ4cZm7PxT2vLn6WbK"),
    ],
    errors: [
      { status: 400, code: "validation_failed", when: "`limit` isn't a whole number from 1 to 200, or `before` isn't the ID of a message in this conversation." },
      { status: 404, code: "not_found", when: "There's no conversation with that ID or number in your workspace." },
    ],
    sample: { pathParams: { id: "42" }, query: { limit: 50 } },
  },
  {
    id: "messages.create",
    href: "/docs/api/messages/create",
    resource: "messages",
    title: "Reply or add a note",
    method: "POST",
    path: "/conversations/{id}/messages",
    summary: "Reply to the customer, or add an internal note for your team.",
    description: text(
      "A reply goes to the customer on the conversation's channel: into their chat window, as an email in the same thread, or as a WhatsApp,",
      "Messenger or Instagram message. A note (`\"private\": true`) stays inside RelayDesk for your team. Returns the new message."
    ),
    permission: { resource: "conversations", access: "write" },
    pathParams: [conversationIdParam],
    headers: [idempotencyHeader],
    body: {
      fields: [
        {
          name: "body",
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 20000,
          example: replyExample.body,
          description: "The text. Spaces around it are trimmed. With a `template`, the message shows the template's `preview` instead.",
        },
        { name: "private", type: "boolean", default: false, description: "`true` for an internal note, which the customer never sees." },
        {
          name: "status",
          type: "string",
          enum: CONVERSATION_STATUSES.filter((status) => status !== "snoozed"),
          example: "resolved",
          description: "Also change the conversation's status once the message is added, like **Send and resolve** in the inbox.",
        },
        uuid(
          "authorId",
          text("Send it as this teammate, who must be able to work in the conversation's inbox.", "Without it, the key sends it, and RelayDesk shows the key's name."),
          { example: EXAMPLE_IDS.wanjiru }
        ),
        {
          ...templateField,
          description: text(
            "WhatsApp replies only: an approved template, for when the reply window has closed.",
            "The same fields as when [starting a conversation](/docs/api/conversations/create)."
          ),
        },
      ],
      example: replyExample,
    },
    responses: [
      { status: 201, description: "The new message", schema: "Message", example: exampleMessage },
      failure(400, "The reply window has closed", {
        error: "It's been more than 24 hours since the customer's last message, so WhatsApp only allows an approved template now.",
        code: "bad_request",
        requestId: "req_3VbK7mTq1ZcH8xWd5NsR",
      }),
      notAllowed("write", "conversations", "req_7TnW2qLc9RbX4kVm1HdJ"),
      conversationNotFound("req_5XrG8kNb3WqZ6tCm2LvP"),
      failure(409, "A request with this Idempotency-Key is still running", {
        error: "A request with this Idempotency-Key is still in progress. Retry in a moment.",
        code: "idempotency_key_in_use",
        requestId: "req_1KmD6vXs4QhT9bNc7RzW",
      }),
    ],
    errors: [
      { status: 400, code: "invalid_json", when: "The body isn't valid JSON." },
      { status: 400, code: "validation_failed", when: "`body` is missing or empty, or another field is invalid. `status` can't be `snoozed`." },
      { status: 400, code: "bad_request", when: "A reply on WhatsApp, Messenger or Instagram after the reply window has closed. `error` says why." },
      { status: 400, code: "bad_request", when: "A reply with a `template` in a conversation that isn't on WhatsApp." },
      { status: 400, code: "unknown_author", when: "`authorId` isn't a teammate in this workspace." },
      { status: 400, code: "author_without_access", when: "The teammate in `authorId` can't work in the conversation's inbox." },
      { status: 404, code: "not_found", when: "There's no conversation with that ID or number in your workspace." },
    ],
    sample: { pathParams: { id: "42" }, body: replyExample },
    notes: md(
      "### Reply windows",
      "",
      "WhatsApp, Messenger and Instagram only take replies for 24 hours after the customer's last message. On Messenger and Instagram inboxes",
      "that use the human agent tag it's 7 days, but only for replies sent as a teammate with `authorId`: Meta allows the tag only on messages",
      "a person writes, so a reply from the key itself still gets 24 hours. After that, a reply gets `400 bad_request` with the reason. Check the",
      "conversation's `replyWindow` first; on WhatsApp you can still send a `template`. Notes can be added at any time.",
      "",
      "### What a reply changes",
      "",
      "A reply counts as your team answering, whether a teammate or the key sends it: the customer stops waiting (`waitingSince` becomes `null`)",
      "and the first reply is recorded. A reply sent as a teammate also assigns an unassigned conversation to them. A note changes nothing about",
      "the conversation, apart from `status` if you send one.",
      "",
      "### Delivery",
      "",
      "The reply is sent after the response. It starts as `pending` (`sent` on website chat), and its `status` changes as the channel reports",
      "back; if it can't be delivered, it becomes `failed` and `error` says why.",
      "",
      "### Mentions",
      "",
      "In a note, `@[Name](mention:<teammate ID>)` mentions a teammate: they get a notification, and webhooks show the mention as `@Name`."
    ),
  },
  {
    id: "contacts.list",
    href: "/docs/api/contacts/list",
    resource: "contacts",
    title: "List customers",
    method: "GET",
    path: "/contacts",
    summary: "Search your customers, or find one by your own ID or their email address.",
    description: text(
      "A [page](/docs/api/pagination) of customers. Each has the fields of the customer object, plus `conversationCount` and `openCount`:",
      "how many conversations they've had, and how many of those aren't resolved."
    ),
    permission: { resource: "contacts", access: "read" },
    query: [
      { name: "q", type: "string", maxLength: 200, example: "kahawa", description: "Search names, email addresses, phone numbers and companies." },
      { name: "identifier", type: "string", minLength: 1, maxLength: 120, example: "4821", description: "Only the customer with exactly this ID of yours." },
      { name: "email", type: "string", minLength: 1, maxLength: 200, example: "amina@example.com", description: "Only customers with exactly this email address, in any case." },
      {
        name: "sort",
        type: "string",
        enum: ["recent", "name", "newest"],
        default: "recent",
        description: "`recent` (latest activity first), `name` (A to Z, with customers who have no name first) or `newest` (most recently added).",
      },
      ...pageParams,
    ],
    responses: [
      { status: 200, description: "A page of customers", schema: "ContactListItem", list: "page", example: exampleContactList },
      failure(400, "A parameter isn't valid", {
        error: "Some fields need attention.",
        code: "validation_failed",
        fields: { sort: "Invalid option: expected one of \"recent\"|\"name\"|\"newest\"" },
        requestId: "req_8WcT3hNx6LqB1mZr4KdV",
      }),
      notAllowed("read", "contacts", "req_4QzR9bKw2TdM7xHn5VcL"),
    ],
    errors: [{ status: 400, code: "validation_failed", when: "A parameter isn't valid, like an unknown `sort`, an empty `identifier` or a `pageSize` over 100." }],
    sample: { query: { sort: "recent", pageSize: 25 } },
    notes: md(
      "### Finding one customer",
      "",
      "`identifier` matches exactly, so you get one customer or none: the way to check whether someone exists before you",
      "[create](/docs/api/contacts/create) them. `email` matches exactly too, in any case, but can find more than one customer: a website",
      "visitor who types an email address into the chat gets a profile of their own.",
      "",
      "`q`, `identifier` and `email` can be combined; a customer has to match all of them."
    ),
  },
  {
    id: "contacts.create",
    href: "/docs/api/contacts/create",
    resource: "contacts",
    title: "Create a customer",
    method: "POST",
    path: "/contacts",
    summary: "Add a customer before they've written to you.",
    description: md(
      "Adds a customer, for example when they sign up on your site. When they later email you from that address, message you on WhatsApp from",
      "that number, or sign in to your website's chat with that ID, it's the same customer. (Website visitors who only type an email address into",
      "the chat get a profile of their own, since anyone can type any address; your team can merge the two.)",
      "",
      "Returns the new customer, and sends a [contact_created](/docs/webhooks/events/contact-created) webhook."
    ),
    permission: { resource: "contacts", access: "write" },
    headers: [idempotencyHeader],
    body: {
      fields: [
        { name: "name", type: "string", required: true, minLength: 1, maxLength: 120, example: newContactExample.name, description: "Their name." },
        {
          name: "email",
          type: "string",
          format: "email",
          maxLength: 200,
          example: newContactExample.email,
          description: "Their email address, stored in lower case. Refused if another customer has it.",
        },
        {
          name: "phone",
          type: "string",
          format: "phone",
          maxLength: 30,
          example: newContactExample.phone,
          description: "Their phone number, with its country code. Everything but digits and `+` is removed: `+254 722 118 095` is stored as `+254722118095`.",
        },
        { name: "identifier", type: "string", maxLength: 120, example: newContactExample.identifier, description: "Your ID for them. Refused if another customer has it." },
        { name: "company", type: "string", maxLength: 120, example: newContactExample.company, description: "Their company." },
        { name: "location", type: "string", maxLength: 120, example: "Nairobi, Kenya", description: "Where they are." },
        {
          name: "customAttributes",
          type: "object",
          additionalProperties: "string",
          example: newContactExample.customAttributes,
          description: "Your own fields, as text: up to 30, with names up to 40 characters and values up to 500.",
        },
      ],
      example: newContactExample,
    },
    responses: [
      { status: 201, description: "The new customer", schema: "Contact", example: exampleNewContact },
      failure(400, "Another customer has this email address", {
        error: "A customer with this email already exists.",
        code: "validation_failed",
        fields: { email: "Already used by another customer." },
        requestId: "req_6CwN1rTz8KbQ3hVx5MdL",
      }),
      notAllowed("write", "contacts", "req_2RhX7mKv4NcW9tBq1ZsF"),
      failure(409, "A request with this Idempotency-Key is still running", {
        error: "A request with this Idempotency-Key is still in progress. Retry in a moment.",
        code: "idempotency_key_in_use",
        requestId: "req_8YtB2qWk5NdR9cHm3LxV",
      }),
    ],
    errors: [
      { status: 400, code: "invalid_json", when: "The body isn't valid JSON." },
      { status: 400, code: "validation_failed", when: "`name` is missing, a field is too long, or `email` isn't an email address." },
      { status: 400, code: "validation_failed", when: "Another customer has this `email` (in any case) or `identifier`." },
      { status: 400, code: "bad_request", when: "`customAttributes` has more than 30 fields." },
    ],
    sample: { body: newContactExample },
    notes: md(
      "### Create or update",
      "",
      "There's no upsert: an email address or ID that's taken gets `400 validation_failed`, with the field named in `fields`. To create or update,",
      "look the customer up with [List customers](/docs/api/contacts/list) and `identifier` first, then create or",
      "[update](/docs/api/contacts/update) them.",
      "",
      "Fields this endpoint doesn't know are ignored. Spaces around `name`, `identifier`, `company`, `location` and custom fields are trimmed."
    ),
  },
  {
    id: "contacts.get",
    href: "/docs/api/contacts/get",
    resource: "contacts",
    title: "Get a customer",
    method: "GET",
    path: "/contacts/{id}",
    summary: "Get a customer, with their channels, stats, recent conversations and notes.",
    description: text(
      "The customer, with everything their profile in RelayDesk shows: where they've talked to you, their stats and satisfaction ratings,",
      "their recent conversations, your team's notes, and other customers who might be the same person."
    ),
    permission: { resource: "contacts", access: "read" },
    pathParams: [contactIdParam],
    responses: [
      { status: 200, description: "The customer, with their profile", schema: "ContactDetail", example: exampleContactDetail },
      notAllowed("read", "contacts", "req_9NkV3sHd6RxZ1wQb8TcL"),
      contactNotFound("req_5TgB2xWn9KqR4cVh7MzD"),
    ],
    errors: [{ status: 404, code: "not_found", when: "There's no customer with that ID in your workspace." }],
    sample: { pathParams: { id: EXAMPLE_IDS.amina } },
  },
  {
    id: "contacts.update",
    href: "/docs/api/contacts/update",
    resource: "contacts",
    title: "Update a customer",
    method: "PATCH",
    path: "/contacts/{id}",
    summary: "Change a customer's details or custom fields, or block them.",
    description: text(
      "Send only the fields you want to change. Returns the customer, and sends a [contact_updated](/docs/webhooks/events/contact-updated)",
      "webhook listing the fields you sent."
    ),
    permission: { resource: "contacts", access: "write" },
    pathParams: [contactIdParam],
    body: {
      fields: [
        {
          name: "name",
          type: "string",
          maxLength: 120,
          description: "Their name. `\"\"` clears it, and they're shown by their email address, phone number or `Visitor` instead.",
        },
        {
          name: "email",
          type: "string",
          format: "email",
          nullable: true,
          maxLength: 200,
          description: text(
            "Their email address, stored in lower case. `null` or `\"\"` removes it. Unlike creating, an address another customer has is accepted:",
            "both profiles then suggest [merging](/docs/customers#merge-duplicates)."
          ),
        },
        {
          name: "phone",
          type: "string",
          format: "phone",
          nullable: true,
          maxLength: 30,
          description: "Their phone number; everything but digits and `+` is removed. `null` or `\"\"` removes it.",
        },
        {
          name: "identifier",
          type: "string",
          nullable: true,
          maxLength: 120,
          description: "Your ID for them. Refused if another customer has it. `null` or `\"\"` removes it.",
        },
        { name: "company", type: "string", maxLength: 120, example: contactPatchExample.company, description: "Their company. `\"\"` clears it." },
        { name: "location", type: "string", maxLength: 120, description: "Where they are. `\"\"` clears it." },
        {
          name: "customAttributes",
          type: "object",
          additionalProperties: "string",
          example: contactPatchExample.customAttributes,
          description: "Replaces all their custom fields, so include the ones you want to keep. `{}` removes them all.",
        },
        { name: "blocked", type: "boolean", description: "`true` blocks them; see `blocked` on the customer object." },
      ],
      example: contactPatchExample,
    },
    responses: [
      { status: 200, description: "The updated customer", schema: "Contact", example: exampleContact },
      failure(400, "A field this endpoint doesn't know", {
        error: "Some fields need attention.",
        code: "validation_failed",
        fields: { plan: "Unknown field. Check the spelling against the docs." },
        requestId: "req_3JcW8tLp5XvN2qRk9BdH",
      }),
      notAllowed("write", "contacts", "req_7MxQ4dRb1VkT6hNc3WzG"),
      contactNotFound("req_1BvH5nZq8CwL3tXr6KmS"),
    ],
    errors: [
      { status: 400, code: "invalid_json", when: "The body isn't valid JSON." },
      { status: 400, code: "validation_failed", when: "A field is invalid, or the endpoint doesn't know it: custom fields go inside `customAttributes`." },
      { status: 400, code: "validation_failed", when: "Another customer has this `identifier`." },
      { status: 400, code: "bad_request", when: "`customAttributes` has more than 30 fields." },
      { status: 404, code: "not_found", when: "There's no customer with that ID in your workspace." },
    ],
    sample: { pathParams: { id: EXAMPLE_IDS.amina }, body: contactPatchExample },
    notes: md(
      "### Webhooks",
      "",
      "`contact_updated` lists every field you sent in `changed`, even ones whose value was already the same. A body with no fields changes",
      "nothing and sends no webhook."
    ),
  },
  {
    id: "contacts.delete",
    href: "/docs/api/contacts/delete",
    resource: "contacts",
    title: "Delete a customer",
    method: "DELETE",
    path: "/contacts/{id}",
    summary: "Delete a customer and all their conversations.",
    description: text(
      "Deletes the customer with every conversation, message and note about them, for example when someone asks you to erase their data.",
      "It can't be undone, and no webhook is sent."
    ),
    permission: { resource: "contacts", access: "write" },
    pathParams: [contactIdParam],
    responses: [
      { status: 200, description: "The customer was deleted", schema: "DeletedContact", example: { deleted: true } },
      notAllowed("write", "contacts", "req_8FqL3vRn5JxB7cTw1MhK"),
      contactNotFound("req_6ZdK1wPs9HtV4nQc2XbM"),
    ],
    errors: [{ status: 404, code: "not_found", when: "There's no customer with that ID in your workspace, for example because they were already deleted." }],
    sample: { pathParams: { id: EXAMPLE_IDS.amina } },
  },
]

/* ───────── Webhooks ───────── */

/** The body of every delivery, plus the headers it's sent with (`headers` is extra to Schema, for the event pages). */
export const webhookEnvelope: Schema & { headers: Field[] } = {
  name: "WebhookEnvelope",
  description: "The JSON body of every webhook delivery, sent as a `POST` to your URL.",
  fields: present([
    uuid("id", "The delivery's ID. It stays the same when a delivery is retried or resent, so use it to skip deliveries you've already handled."),
    { name: "event", type: "string", enum: WEBHOOK_EVENT_NAMES, description: "The [event type](/docs/webhooks/events)." },
    uuid("workspaceId", "The workspace it happened in."),
    dateTime("createdAt", "When the event happened. A retry can arrive much later."),
    { name: "data", type: "object", description: "What happened. Each event type has its own fields." },
  ]),
  example: envelopeExample("message_created", exampleEvents.message_created),
  headers: present([
    { name: "Content-Type", type: "string", example: "application/json", description: "Always `application/json`." },
    { name: "User-Agent", type: "string", example: "RelayDesk-Webhooks/1.0", description: "Always `RelayDesk-Webhooks/1.0`." },
    { name: "X-RelayDesk-Event", type: "string", enum: WEBHOOK_EVENT_NAMES, example: "message_created", description: "The event type, the same as the body's `event`." },
    uuid("X-RelayDesk-Delivery", "The delivery's ID, the same as the body's `id`. Retries and resends keep it.", { example: EXAMPLE_IDS.delivery }),
    { name: "X-RelayDesk-Timestamp", type: "integer", example: 1795249179, description: "When this attempt was sent, in Unix seconds. Each retry has a new one." },
    {
      name: "X-RelayDesk-Signature",
      type: "string",
      example: "sha256=4a82b3da17afd4cf1c75c951e43b44f1fe8987960abce1034a13df95409de3d4",
      description: text(
        "`sha256=` and the hex HMAC-SHA256 of the timestamp, a dot and the raw body, keyed with the webhook's signing secret.",
        "See [Verify signatures](/docs/webhooks/signatures)."
      ),
    },
    {
      name: "X-RelayDesk-Signature-Previous",
      type: "string",
      required: false,
      description: "Only for a while after the signing secret is rolled with the old one kept: the same signature, made with the old secret.",
    },
  ]),
}

// `data` is stored as jsonb, so its keys arrive shortest first; the fields below are listed in that order.
const conversationIdField = uuid("conversationId", "The conversation's ID.")
const conversationNumberField: Field = { name: "conversationNumber", type: "integer", description: "Its number, like 42." }

const contactName: Field = { name: "name", type: "string", description: "Their name, or `\"\"` if they haven't given one." }
const contactEmail: Field = { name: "email", type: "string", format: "email", nullable: true, description: "Their email address." }
const contactPhone: Field = { name: "phone", type: "string", format: "phone", nullable: true, description: "Their phone number." }
const contactCompany: Field = { name: "company", type: "string", description: "Their company, or `\"\"`." }
const contactIdField = uuid("contactId", "The customer's ID.")
const contactIdentifier: Field = { name: "identifier", type: "string", nullable: true, description: "Your ID for the customer." }

const CONVERSATION_CHANGES = ["status", "snoozedUntil", "priority", "assigneeId", "teamId", "muted", "slaPolicyId"] as const

const events: WebhookEvent[] = [
  {
    name: "conversation_created",
    href: "/docs/webhooks/events/conversation-created",
    title: "Conversation created",
    summary: "A new conversation started, whoever started it.",
    description: md(
      "Sent when a conversation starts: a customer writes to you on any channel and it doesn't continue a conversation they already have, or your",
      "team or the API starts one with them. Conversations from blocked customers send it too, though they start resolved.",
      "",
      "When the customer started it, a `message_created` for their first message is sent just before this event. When your team started it, you",
      "also get a `message_created` for the first message."
    ),
    data: [uuid("inboxId", "The inbox it's in."), uuid("contactId", "The customer's ID."), conversationIdField, conversationNumberField],
    example: exampleEvents.conversation_created,
  },
  {
    name: "message_created",
    href: "/docs/webhooks/events/message-created",
    title: "Message created",
    summary: "A customer wrote, your team replied, or someone added a note.",
    description: md(
      "Sent for every message from the customer (`incoming`), reply to them (`outgoing`) and internal note (`note`), including replies and notes",
      "from the API and automations.",
      "",
      "It isn't sent for activity lines, like “Wanjiru Kamau assigned this to Baraka Otieno”, for the greeting, away message and satisfaction",
      "survey RelayDesk sends by itself, or for replies your team sends from the channel's own app, like Meta Business Suite."
    ),
    data: [
      {
        name: "body",
        type: "string",
        description: "The text. It can be empty when the message is only files. Mentions in notes appear as plain `@Name`; WhatsApp templates as their preview.",
      },
      { name: "type", type: "string", enum: ["incoming", "outgoing", "note"], description: "`incoming` from the customer, `outgoing` to them, or an internal `note`." },
      uuid(
        "senderId",
        text(
          "Replies and notes only: the teammate who sent it, or `null` when it came from an API key, an automation or RelayDesk itself.",
          "Customer messages leave it out; the sender is the conversation's customer."
        ),
        { nullable: true, required: false }
      ),
      uuid("messageId", "The message's ID. [List messages](/docs/api/messages/list) has the whole message, with its attachments."),
      conversationIdField,
      conversationNumberField,
    ],
    example: exampleEvents.message_created,
  },
  {
    name: "conversation_updated",
    href: "/docs/webhooks/events/conversation-updated",
    title: "Conversation updated",
    summary: "A conversation's status, assignee, team, priority, labels, snooze, mute or SLA policy changed.",
    description: md(
      "Sent when something about a conversation changes, other than it being resolved (that's `conversation_resolved`): by a teammate, an",
      "automation, the API, or RelayDesk itself, as when a snooze ends or the customer's message reopens a pending or snoozed conversation.",
      "",
      "Changes made together come in one event, except labels: label changes always come in an event of their own, with `changes: [\"labels\"]`.",
      "Automatic assignment, and a teammate taking an unassigned conversation by replying to it, aren't reported; fetch the conversation to see",
      "who has it."
    ),
    data: [
      {
        name: "changes",
        type: "array",
        items: { type: "string", enum: [...CONVERSATION_CHANGES, "labels"] },
        description: "What changed. The new values are on the [conversation](/docs/api/conversations/get).",
      },
      conversationIdField,
      conversationNumberField,
    ],
    example: exampleEvents.conversation_updated,
  },
  {
    name: "conversation_resolved",
    href: "/docs/webhooks/events/conversation-resolved",
    title: "Conversation resolved",
    summary: "A conversation was resolved.",
    description: md(
      "Sent instead of `conversation_updated` when a conversation is resolved: by a teammate, an automation, the API, or RelayDesk's",
      "auto-resolve after a quiet spell.",
      "",
      "If the customer replies in the same email thread, the conversation reopens (unless it's muted) and you get `conversation_updated` with",
      "`status` in `changes`. On chat channels, their next message starts a new conversation instead."
    ),
    data: [
      {
        name: "changes",
        type: "array",
        items: { type: "string", enum: CONVERSATION_CHANGES },
        description: "Always includes `status`, plus anything else that changed in the same step, like `snoozedUntil` or `priority`.",
      },
      conversationIdField,
      conversationNumberField,
    ],
    example: exampleEvents.conversation_resolved,
  },
  {
    name: "contact_created",
    href: "/docs/webhooks/events/contact-created",
    title: "Customer created",
    summary: "A new customer was added.",
    description: md(
      "Sent when a customer is added: someone writes to you for the first time, your team or the API starts a conversation with an address or",
      "number you didn't know, or a teammate or the API creates a customer.",
      "",
      "Customers added by a CSV import don't send it."
    ),
    data: [contactName, contactEmail, contactPhone, contactCompany, contactIdField, contactIdentifier],
    example: exampleEvents.contact_created,
  },
  {
    name: "contact_updated",
    href: "/docs/webhooks/events/contact-updated",
    title: "Customer updated",
    summary: "A customer's details were changed, or another customer was merged into them.",
    description: md(
      "Sent when a teammate or the API changes a customer's details, and when a teammate merges another customer into this one.",
      "",
      "Details RelayDesk fills in by itself, like a name taken from an email they send, don't send it, and neither do CSV imports."
    ),
    data: [
      contactName,
      contactEmail,
      contactPhone,
      {
        name: "changed",
        type: "array",
        items: { type: "string", enum: ["name", "email", "phone", "identifier", "company", "location", "customAttributes", "blocked", "merged"] },
        description: "The fields in the update, even ones whose value didn't change. After a merge, `[\"merged\"]`.",
      },
      contactCompany,
      contactIdField,
      contactIdentifier,
      uuid(
        "mergedContactId",
        "After a merge only: the customer that was merged into this one, which no longer exists. Point anything that used its ID at `contactId`.",
        { required: false }
      ),
    ],
    example: exampleEvents.contact_updated,
  },
  {
    name: "csat_submitted",
    href: "/docs/webhooks/events/csat-submitted",
    title: "Rating submitted",
    summary: "A customer rated a conversation.",
    description: md(
      "Sent when a customer answers the satisfaction survey RelayDesk sends after a conversation is resolved: in the website chat, or on the",
      "survey page linked from the message they get on other channels.",
      "",
      "They can change their answer for 14 days after the survey was sent, and each answer sends this event again."
    ),
    data: [
      { name: "rating", type: "integer", minimum: 1, maximum: 5, description: "From 1 (very unhappy) to 5 (very happy)." },
      { name: "comment", type: "string", maxLength: 2000, description: "What they wrote, or `\"\"`." },
      conversationIdField,
      conversationNumberField,
    ],
    example: exampleEvents.csat_submitted,
  },
  {
    name: "ping",
    href: "/docs/webhooks/events/ping",
    title: "Ping",
    summary: "A test event, sent when an admin chooses Send test.",
    description: md(
      "Sent when an admin chooses **Send test** next to a webhook in **Settings → API & webhooks**, to check your endpoint. A webhook gets it",
      "whatever events it's subscribed to.",
      "",
      "It's signed like every other event. Answer with a `2xx` status and do nothing else."
    ),
    data: [{ name: "message", type: "string", description: "Always “This is a test event from RelayDesk settings.”" }],
    example: exampleEvents.ping,
  },
]

/** Every event, with every `data` field marked as always present unless it says otherwise. */
export const webhookEvents: WebhookEvent[] = events.map((event) => ({ ...event, data: present(event.data) }))

/* ───────── Error codes ───────── */

export const errorCodes: { status: number; code: string; description: string }[] = [
  {
    status: 400,
    code: "validation_failed",
    description: text(
      "A field or query parameter is missing, invalid or unknown; `fields` says which, and why.",
      "Also used when an email address or customer ID belongs to another customer, or a label doesn't exist."
    ),
  },
  { status: 400, code: "invalid_json", description: "The body isn't valid JSON." },
  {
    status: 400,
    code: "bad_request",
    description: "The request can't be done as asked, like a reply after a WhatsApp conversation's 24-hour window closed. `error` says why.",
  },
  { status: 400, code: "unknown_author", description: "`authorId` isn't a teammate in this workspace." },
  { status: 400, code: "author_without_access", description: "The teammate in `authorId` can't work in the conversation's inbox." },
  {
    status: 400,
    code: "invalid_idempotency_key",
    description: "The `Idempotency-Key` header isn't 1 to 255 printable ASCII characters without spaces.",
  },
  { status: 401, code: "authentication_required", description: "There's no `Authorization` header." },
  { status: 401, code: "invalid_authorization_header", description: "The `Authorization` header isn't `Bearer` followed by a key." },
  { status: 401, code: "invalid_api_key", description: "The key doesn't exist, or part of it is missing." },
  { status: 401, code: "api_key_expired", description: "The key reached its expiry time, or it was rolled and the old key's grace period is over." },
  { status: 401, code: "api_key_revoked", description: "The key was revoked, or rolled with “Stop it now”." },
  {
    status: 403,
    code: "insufficient_permissions",
    description: "The key isn't allowed to do this. The `X-RelayDesk-Required-Permission` header names what it needs, like `contacts:write`.",
  },
  {
    status: 404,
    code: "not_found",
    description: "There's no conversation, customer or inbox with that ID (or number) in your workspace, or no endpoint at that path, like `/api/v1/customers`.",
  },
  {
    status: 405,
    code: "method_not_allowed",
    description: "The endpoint doesn't take that method, like `PUT /api/v1/conversations/42`. The `Allow` header lists the ones it does.",
  },
  { status: 409, code: "idempotency_key_in_use", description: "A request with this `Idempotency-Key` is still running. Retry in a moment." },
  { status: 422, code: "idempotency_key_reused", description: "This `Idempotency-Key` was already used for a different request: another method, path or body." },
  { status: 429, code: "rate_limited", description: "The key made more than 300 requests this minute. Wait the number of seconds in `Retry-After`." },
  { status: 500, code: "internal_error", description: "Something went wrong on our side. Retry with backoff, and quote the `requestId` if it keeps happening." },
]
