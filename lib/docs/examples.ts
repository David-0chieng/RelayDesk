/** Example objects for the reference pages, in exactly the shape the API returns. */

const ids = {
  workspace: "906ca0ae-89f3-4f24-b8e7-a6d443487b9f",
  key: "a080a33c-5e5e-48ae-a7cf-f3e1c6391f02",
  webInbox: "bbd8b32a-dabb-4c09-add3-9d6e1aff6f73",
  emailInbox: "4f0e7d8c-2a61-4b3e-9c55-7e1d3a9b6f20",
  wanjiru: "0e229876-2b98-450e-834c-ea61b8030e54",
  baraka: "879cea80-8da7-40f5-8fd1-3688c7cb9d23",
  billing: "bc907a59-94eb-46fb-b113-9583b64f498f",
  vip: "ac10c6c4-1619-42b2-9999-e7eccda462c5",
  billingLabel: "f72e7959-95dd-48d5-937f-32323fb243e3",
  amina: "6908876e-7f0a-41a2-ba3c-1a07f103ba73",
  conversation: "90b0d12c-82f4-49de-8600-f3f3f9917a99",
  sla: "5c2d9e1a-7b3f-4a8e-b6d0-1f9c3e7a2b45",
  message1: "71a9a5b2-a573-4c93-a839-330389513736",
  message2: "c4e8f0a2-3b6d-4f1e-8a9c-2d7b5e0f1a36",
  message3: "107267ef-55a9-4ddf-a83b-a0d8671d80a8",
  file: "e2b7c9d4-6a1f-4e3b-9d8c-5f0a2b7e1c93",
  delivery: "d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24",
}

export const EXAMPLE_IDS = ids

export const exampleWorkspace = {
  workspace: { id: ids.workspace, name: "Mlima Coffee", timezone: "Africa/Nairobi" },
  apiKey: { id: ids.key, name: "Order sync", permissions: { conversations: "write", contacts: "read" }, expiresAt: "2027-02-19T09:32:03.736Z" },
  inboxes: [
    { id: ids.webInbox, name: "Website chat", channel: "widget", enabled: true },
    { id: ids.emailInbox, name: "Support email", channel: "email", enabled: true },
  ],
  teammates: [
    { id: ids.wanjiru, name: "Wanjiru Kamau", email: "wanjiru@mlimacoffee.co.ke", role: "admin", availability: "online" },
    { id: ids.baraka, name: "Baraka Otieno", email: "baraka@mlimacoffee.co.ke", role: "agent", availability: "busy" },
  ],
  teams: [{ id: ids.billing, name: "Billing" }],
  labels: [
    { id: ids.billingLabel, name: "billing", color: "#2563eb" },
    { id: ids.vip, name: "vip", color: "#9333ea" },
  ],
}

const contactSummary = { id: ids.amina, name: "Amina Hassan", email: "amina@example.com", phone: "+254712345678", avatarUrl: null }

export const exampleConversationSummary = {
  id: ids.conversation,
  number: 42,
  status: "open",
  priority: "high",
  subject: "",
  inboxId: ids.webInbox,
  channel: "widget",
  contact: contactSummary,
  assigneeId: ids.wanjiru,
  teamId: null,
  labelIds: [ids.vip],
  unreadCount: 1,
  muted: false,
  lastMessageAt: "2026-11-21T08:19:39.046Z",
  lastMessagePreview: "Can I change the delivery day to Friday?",
  waitingSince: "2026-11-21T08:19:34.010Z",
  snoozedUntil: null,
  slaDueAt: "2026-11-21T09:19:34.010Z",
  createdAt: "2026-11-21T08:19:34.010Z",
}

export const exampleConversation = {
  ...exampleConversationSummary,
  contactSourceId: "user:4821",
  identityStatus: "verified",
  firstReplyAt: null,
  resolvedAt: null,
  firstResponseDueAt: "2026-11-21T09:19:34.010Z",
  nextResponseDueAt: null,
  resolutionDueAt: "2026-11-22T08:19:34.010Z",
  slaPolicyId: ids.sla,
  meta: { pageUrl: "https://mlimacoffee.co.ke/account/orders", pageTitle: "Your orders · Mlima Coffee", browser: "Chrome on Android" },
  replyWindow: { open: true, endsAt: null, reason: null, templatesAllowed: false },
  csat: null,
}

export const exampleConversationList = { items: [exampleConversationSummary], total: 17, page: 1, pageSize: 25 }

export const exampleMessage = {
  id: ids.message2,
  conversationId: ids.conversation,
  type: "outgoing",
  senderType: "user",
  sender: { id: ids.wanjiru, name: "Wanjiru Kamau", avatarUrl: null },
  body: "Yes, Friday works. I've moved your delivery to Friday morning.",
  html: null,
  attributes: {},
  status: "delivered",
  error: null,
  attachments: [],
  createdAt: "2026-11-21T08:24:12.518Z",
}

export const exampleMessages = {
  items: [
    {
      id: ids.message1,
      conversationId: ids.conversation,
      type: "incoming",
      senderType: "contact",
      sender: { id: ids.amina, name: "Amina Hassan", avatarUrl: null },
      body: "Can I change the delivery day to Friday?",
      html: null,
      attributes: {},
      status: "delivered",
      error: null,
      attachments: [
        {
          id: ids.file,
          fileName: "order-KE-1042.pdf",
          contentType: "application/pdf",
          size: 48213,
          url: `https://YOUR-RELAYDESK/api/files/${ids.file}?sig=Zk3x…`,
        },
      ],
      createdAt: "2026-11-21T08:19:39.046Z",
    },
    exampleMessage,
  ],
  hasMore: false,
}

export const exampleNote = {
  id: ids.message3,
  conversationId: ids.conversation,
  type: "note",
  senderType: "system",
  sender: null,
  body: "Courier confirmed: the parcel left the Thika depot this morning.",
  html: null,
  attributes: { apiKey: "Order sync" },
  status: "sent",
  error: null,
  attachments: [],
  createdAt: "2026-11-21T08:31:05.902Z",
}

export const exampleContact = {
  id: ids.amina,
  name: "Amina Hassan",
  email: "amina@example.com",
  phone: "+254712345678",
  identifier: "4821",
  company: "Kahawa Roasters",
  location: "Nairobi, Kenya",
  avatarUrl: null,
  customAttributes: { plan: "wholesale", accountManager: "Baraka" },
  blocked: false,
  createdAt: "2026-03-02T10:15:44.120Z",
  lastActivityAt: "2026-11-21T08:19:39.053Z",
}

export const exampleContactListItem = { ...exampleContact, conversationCount: 6, openCount: 1 }

export const exampleContactList = { items: [exampleContactListItem], total: 1227, page: 1, pageSize: 25 }

export const exampleContactDetail = {
  contact: exampleContact,
  channels: [{ inboxId: ids.webInbox, inboxName: "Website chat", channel: "widget", handle: null, verified: true }],
  stats: { conversations: 6, open: 1, csatAverage: 4.8, csatScore: 100, csatCount: 5, avgFirstResponse: 312 },
  conversations: [
    {
      id: ids.conversation,
      number: 42,
      status: "open",
      inboxId: ids.webInbox,
      channel: "widget",
      subject: "",
      lastMessageAt: "2026-11-21T08:19:39.046Z",
      lastMessagePreview: "Can I change the delivery day to Friday?",
      assigneeId: ids.wanjiru,
    },
  ],
  notes: [{ id: "8a1c3e5f-7b9d-4f2a-a6c8-0e2b4d6f8a13", body: "Prefers deliveries before 10am.", author: { id: ids.baraka, name: "Baraka Otieno", avatarUrl: null }, createdAt: "2026-09-14T13:02:11.000Z" }],
  possibleDuplicates: [],
}

/* ───────── Errors ───────── */

export const exampleError = { error: "That conversation wasn't found.", code: "not_found", requestId: "req_IdDc6Y7RycgjEvY2TUHS" }

export const exampleValidationError = {
  error: "Some fields need attention.",
  code: "validation_failed",
  fields: { name: "This field is required.", email: "Enter a valid email." },
  requestId: "req_XlJFcXxKlMUV4rrSW8Lz",
}

/* ───────── Webhooks ───────── */

export function webhookEnvelope(event: string, data: Record<string, unknown>) {
  return { id: ids.delivery, event, workspaceId: ids.workspace, createdAt: "2026-11-21T08:19:39.210Z", data }
}

export const exampleEvents: Record<string, Record<string, unknown>> = {
  conversation_created: { conversationId: ids.conversation, conversationNumber: 42, inboxId: ids.webInbox, contactId: ids.amina },
  message_created: {
    conversationId: ids.conversation,
    conversationNumber: 42,
    messageId: ids.message1,
    type: "incoming",
    body: "Can I change the delivery day to Friday?",
  },
  message_created_reply: {
    conversationId: ids.conversation,
    conversationNumber: 42,
    messageId: ids.message2,
    type: "outgoing",
    body: "Yes, Friday works. I've moved your delivery to Friday morning.",
    senderId: ids.wanjiru,
  },
  conversation_updated: { conversationId: ids.conversation, conversationNumber: 42, changes: ["assigneeId", "labels"] },
  conversation_resolved: { conversationId: ids.conversation, conversationNumber: 42, changes: ["status"] },
  contact_created: { contactId: ids.amina, name: "Amina Hassan", email: "amina@example.com", phone: "+254712345678", company: "", identifier: "4821" },
  contact_updated: {
    contactId: ids.amina,
    name: "Amina Hassan",
    email: "amina@example.com",
    phone: "+254712345678",
    company: "Kahawa Roasters",
    identifier: "4821",
    changed: ["company"],
  },
  csat_submitted: { conversationId: ids.conversation, conversationNumber: 42, rating: 5, comment: "Quick and friendly, thank you!" },
  ping: { message: "This is a test event from RelayDesk settings." },
}
