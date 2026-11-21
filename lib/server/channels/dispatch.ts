import "server-only"

import { eq } from "drizzle-orm"

import { decryptJson } from "../crypto"
import { db, schema } from "../db"
import { updateMessageStatus } from "../services/conversations"

export type InboxRow = typeof schema.inboxes.$inferSelect
export type MessageRow = typeof schema.messages.$inferSelect
export type ConversationRow = typeof schema.conversations.$inferSelect
export type FileRow = typeof schema.files.$inferSelect

export const inboxSecrets = <T extends object>(inbox: Pick<InboxRow, "secrets">) => decryptJson<Partial<T>>(inbox.secrets, {})

export interface OutgoingContext {
  inbox: InboxRow
  conversation: ConversationRow
  message: MessageRow
  contact: typeof schema.contacts.$inferSelect
  sourceId: string | null
  files: FileRow[]
}

/** A delivery problem with a message an agent can act on. */
export class DeliveryError extends Error {}

async function adapterFor(channel: InboxRow["channel"]) {
  switch (channel) {
    case "email":
      return (await import("./email")).sendEmailReply
    case "whatsapp":
      return (await import("./whatsapp")).sendWhatsApp
    case "messenger":
      return (await import("./messenger")).sendMessenger
    case "instagram":
      return (await import("./instagram")).sendInstagram
    default:
      return null
  }
}

/** Sends one pending outgoing message through its channel and records the result. */
export async function deliverMessage(messageId: string) {
  const [row] = await db
    .select({
      message: schema.messages,
      conversation: schema.conversations,
      inbox: schema.inboxes,
      contact: schema.contacts,
      identity: schema.contactIdentities,
      demo: schema.workspaces.demo,
    })
    .from(schema.messages)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.messages.workspaceId))
    .innerJoin(schema.conversations, eq(schema.conversations.id, schema.messages.conversationId))
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.conversations.inboxId))
    .innerJoin(schema.contacts, eq(schema.contacts.id, schema.conversations.contactId))
    .leftJoin(schema.contactIdentities, eq(schema.contactIdentities.id, schema.conversations.contactIdentityId))
    .where(eq(schema.messages.id, messageId))
    .limit(1)
  if (!row || row.message.status !== "pending" || row.message.type !== "outgoing") return

  const send = await adapterFor(row.inbox.channel)
  // The demo's channels aren't connected to anything real: replies count as sent without leaving the server.
  if (!send || row.demo) {
    await updateMessageStatus(row.message.workspaceId, messageId, { status: "sent" })
    return
  }
  const files = await db.select().from(schema.files).where(eq(schema.files.messageId, messageId))
  try {
    if (!row.inbox.enabled) throw new DeliveryError(`The ${row.inbox.name} inbox is turned off.`)
    const result = await send({
      inbox: row.inbox,
      conversation: row.conversation,
      message: row.message,
      contact: row.contact,
      sourceId: row.identity?.sourceId ?? null,
      files,
    })
    await updateMessageStatus(row.message.workspaceId, messageId, { status: "sent", externalId: result.externalId ?? null })
    if (row.inbox.lastError) {
      await db.update(schema.inboxes).set({ lastError: null, lastErrorAt: null }).where(eq(schema.inboxes.id, row.inbox.id))
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown error"
    console.error(`[deliver] ${row.inbox.channel} message ${messageId} failed:`, reason)
    await updateMessageStatus(row.message.workspaceId, messageId, { status: "failed", error: reason.slice(0, 500) })
    await db.update(schema.inboxes).set({ lastError: reason.slice(0, 500), lastErrorAt: new Date() }).where(eq(schema.inboxes.id, row.inbox.id))
  }
}
