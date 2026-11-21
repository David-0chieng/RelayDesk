import "server-only"

import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import type { NotificationDTO } from "@/lib/shared/dto"
import type { NotificationPrefs, NotificationType } from "@/lib/shared/types"

import { db, schema, type Tx } from "../db"
import { isDemoEmail } from "../demo/accounts"
import { appUrl } from "../env"
import { sendSystemEmail, simpleEmailHtml, systemMailConfigured } from "../mail"
import { publish } from "../realtime/publish"
import type { MemberRow } from "./context"
import { defer } from "./defer"
import { avatarUrl, iso } from "./serialize"

const PREF_FOR: Record<NotificationType, keyof NotificationPrefs> = {
  assigned: "assigned",
  mention: "mention",
  new_message: "newMessage",
  new_conversation: "newMessage",
  sla_breach: "slaBreach",
}

export interface NotifyInput {
  workspaceId: string
  members: MemberRow[]
  recipientIds: string[]
  type: NotificationType
  conversation: { id: string; number: number; inboxId: string }
  actor: MemberRow | null
  title: string
  body?: string
}

/** Creates in-app notifications (respecting each person's settings) and emails them if asked. */
export async function notify(tx: Tx, input: NotifyInput) {
  const recipients = input.members.filter(
    (member) =>
      input.recipientIds.includes(member.id) &&
      member.id !== input.actor?.id &&
      member.notificationPrefs[PREF_FOR[input.type]]
  )
  if (!recipients.length) return

  const rows = await tx
    .insert(schema.notifications)
    .values(
      recipients.map((member) => ({
        workspaceId: input.workspaceId,
        userId: member.id,
        type: input.type,
        conversationId: input.conversation.id,
        actorUserId: input.actor?.id ?? null,
        title: input.title,
        body: input.body ?? "",
      }))
    )
    .returning()

  await publish(
    tx,
    input.workspaceId,
    rows.map((row) => ({
      audience: `user:${row.userId}` as const,
      type: "notification.created",
      payload: notificationDTO(row, input.conversation.number, input.actor) as unknown as Record<string, unknown>,
    }))
  )

  // Demo teammates' addresses can't receive mail.
  const emailTo = recipients.filter((member) => member.notificationPrefs.email && !isDemoEmail(member.email))
  if (emailTo.length && systemMailConfigured()) {
    const link = `${appUrl()}/inbox?c=${input.conversation.number}`
    defer(async () => {
      for (const member of emailTo) {
        await sendSystemEmail({
          to: member.email,
          subject: `${input.title} · #${input.conversation.number}`,
          text: `${input.title}\n\n${input.body ?? ""}\n\nOpen the conversation: ${link}`,
          html: simpleEmailHtml({
            heading: input.title,
            paragraphs: input.body ? [input.body] : [],
            action: { label: `Open conversation #${input.conversation.number}`, url: link },
          }),
        })
      }
    })
  }
}

export function notificationDTO(
  row: typeof schema.notifications.$inferSelect,
  conversationNumber: number | null,
  actor: Pick<MemberRow, "id" | "name" | "avatarFileId"> | null
): NotificationDTO {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    conversationId: row.conversationId,
    conversationNumber,
    actor: actor ? { id: actor.id, name: actor.name, avatarUrl: avatarUrl(actor.avatarFileId) } : null,
    readAt: iso(row.readAt),
    createdAt: row.createdAt.toISOString(),
  }
}

export async function listNotifications(workspaceId: string, userId: string, members: MemberRow[], limit = 50) {
  const { notifications, conversations } = schema
  const rows = await db
    .select({ notification: notifications, number: conversations.number })
    .from(notifications)
    .leftJoin(conversations, eq(conversations.id, notifications.conversationId))
    .where(and(eq(notifications.workspaceId, workspaceId), eq(notifications.userId, userId)))
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
  const byId = new Map(members.map((member) => [member.id, member]))
  return rows.map(({ notification, number }) =>
    notificationDTO(notification, number ?? null, notification.actorUserId ? (byId.get(notification.actorUserId) ?? null) : null)
  )
}

export async function markNotificationsRead(userId: string, ids: string[] | "all", workspaceId: string) {
  const where =
    ids === "all"
      ? and(eq(schema.notifications.userId, userId), eq(schema.notifications.workspaceId, workspaceId), isNull(schema.notifications.readAt))
      : and(eq(schema.notifications.userId, userId), inArray(schema.notifications.id, ids))
  await db.update(schema.notifications).set({ readAt: new Date() }).where(where)
}
