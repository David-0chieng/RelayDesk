import "server-only"

import { and, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm"

import { db, schema } from "../db"
import { publish } from "../realtime/publish"
import { loadMembers, loadWorkspace } from "./context"
import { emailUnseenReplies } from "./continuity"
import { listItemEvent, postMessage, updateConversation, type Actor } from "./conversations"
import { notify } from "./notifications"
import { replyWindow } from "./serialize"
import { overdueConversations } from "./sla"
import { pruneApiData } from "./developer"
import { defer } from "./defer"
import { retryDueWebhooks } from "./webhooks"

const LEASE_SECONDS = 55
const system = (name: string): Actor => ({ kind: "system", name })

/**
 * Background work for one workspace. Runs from the Vercel cron job, from the live stream of anyone
 * with the dashboard or a chat widget open, and after API calls and incoming channel webhooks (see
 * nudgeTick); the lease makes sure only one server instance does it per minute.
 */
export async function maybeRunTick(workspaceId: string) {
  const [won] = await db
    .update(schema.workspaces)
    .set({ tickLeaseUntil: sql`now() + make_interval(secs => ${LEASE_SECONDS})` })
    .where(
      and(
        eq(schema.workspaces.id, workspaceId),
        or(isNull(schema.workspaces.tickLeaseUntil), lt(schema.workspaces.tickLeaseUntil, sql`now()`))
      )
    )
    .returning({ id: schema.workspaces.id, demo: schema.workspaces.demo })
  if (!won) return false
  try {
    await runTick(workspaceId, won.demo)
  } catch (error) {
    console.error(`[tick] workspace ${workspaceId}:`, error instanceof Error ? error.stack : error)
  } finally {
    await db.update(schema.workspaces).set({ lastTickAt: new Date() }).where(eq(schema.workspaces.id, workspaceId))
  }
  return true
}

const nudged = new Map<string, number>()

/**
 * Runs the workspace's tick after the current request, if one is due, so background work like webhook
 * retries keeps up with any activity (API calls, messages arriving from channels), not only with open
 * dashboards. Each server instance asks at most every 30 seconds per workspace; the lease decides.
 */
export function nudgeTick(workspaceId: string) {
  const now = Date.now()
  if (now - (nudged.get(workspaceId) ?? 0) < 30_000) return
  if (nudged.size > 10_000) nudged.clear()
  nudged.set(workspaceId, now)
  defer(() => maybeRunTick(workspaceId))
}

async function runTick(workspaceId: string, demo: boolean) {
  await wakeSnoozed(workspaceId)
  await flagSlaBreaches(workspaceId)
  await autoResolve(workspaceId)
  // The demo has no real mailbox, and its visitors' chats must never turn into email.
  if (!demo) await syncEmailInboxes(workspaceId)
  if (!demo) await refreshInstagramTokens(workspaceId)
  await retryDueWebhooks(workspaceId)
  if (!demo) await emailUnseenReplies(workspaceId)
  await pruneApiData(workspaceId)
}

async function wakeSnoozed(workspaceId: string) {
  const due = await db
    .select({ id: schema.conversations.id })
    .from(schema.conversations)
    .where(
      and(
        eq(schema.conversations.workspaceId, workspaceId),
        eq(schema.conversations.status, "snoozed"),
        lte(schema.conversations.snoozedUntil, new Date())
      )
    )
    .limit(100)
  for (const conversation of due) {
    await updateConversation({
      workspaceId,
      conversationId: conversation.id,
      actor: system("RelayDesk"),
      patch: { status: "open" },
      statusActivity: "Snooze ended, so this is back in the queue",
    }).catch((error) => console.error("[tick] wake snoozed:", error))
  }
}

async function flagSlaBreaches(workspaceId: string) {
  const overdue = await overdueConversations(workspaceId)
  if (!overdue.length) return
  const members = await loadMembers(workspaceId)
  const admins = members.filter((member) => member.role === "admin").map((member) => member.id)
  for (const conversation of overdue) {
    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(schema.conversations)
        .set({ slaBreachNotifiedAt: new Date() })
        .where(and(eq(schema.conversations.id, conversation.id), isNull(schema.conversations.slaBreachNotifiedAt)))
        .returning()
      if (!claimed) return
      const [inbox] = await tx.select().from(schema.inboxes).where(eq(schema.inboxes.id, claimed.inboxId))
      const which =
        !claimed.firstReplyAt && claimed.firstResponseDueAt && claimed.firstResponseDueAt < new Date()
          ? "first response"
          : claimed.waitingSince && claimed.nextResponseDueAt && claimed.nextResponseDueAt < new Date()
            ? "next response"
            : "resolution"
      await notify(tx, {
        workspaceId,
        members,
        recipientIds: [...new Set([...(claimed.assigneeId ? [claimed.assigneeId] : []), ...admins])],
        type: "sla_breach",
        conversation: { id: claimed.id, number: claimed.number, inboxId: claimed.inboxId },
        actor: null,
        title: `#${claimed.number} missed its ${which} target`,
        body: claimed.lastMessagePreview,
      })
      await publish(tx, workspaceId, [await listItemEvent(tx, claimed, inbox.channel)])
    })
  }
}

async function autoResolve(workspaceId: string) {
  const workspace = await loadWorkspace(workspaceId)
  const settings = workspace.settings.autoResolve
  if (!settings.enabled || settings.afterHours < 1) return
  const cutoff = new Date(Date.now() - settings.afterHours * 3_600_000)
  // Only conversations where we spoke last: never close on a customer who is waiting for us.
  const stale = await db
    .select({ conversation: schema.conversations, inbox: schema.inboxes })
    .from(schema.conversations)
    .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.conversations.inboxId))
    .where(
      and(
        eq(schema.conversations.workspaceId, workspaceId),
        inArray(schema.conversations.status, ["open", "pending"]),
        isNull(schema.conversations.waitingSince),
        lt(schema.conversations.lastMessageAt, cutoff)
      )
    )
    .limit(50)
  for (const { conversation, inbox } of stale) {
    try {
      if (settings.message.trim() && replyWindow(conversation, inbox.channel, inbox.config, "automatic").open) {
        await postMessage({ workspaceId, conversationId: conversation.id, actor: system("RelayDesk"), body: settings.message })
      }
      await updateConversation({
        workspaceId,
        conversationId: conversation.id,
        actor: system("RelayDesk"),
        patch: { status: "resolved" },
        statusActivity: `Resolved automatically after ${settings.afterHours} hours without a reply`,
      })
    } catch (error) {
      console.error("[tick] auto-resolve:", error)
    }
  }
}

async function syncEmailInboxes(workspaceId: string) {
  const inboxes = await db
    .select()
    .from(schema.inboxes)
    .where(and(eq(schema.inboxes.workspaceId, workspaceId), eq(schema.inboxes.channel, "email"), eq(schema.inboxes.enabled, true)))
  const imapInboxes = inboxes.filter((inbox) => (inbox.config.imap as { enabled?: boolean } | undefined)?.enabled)
  if (!imapInboxes.length) return
  const { syncImapInbox } = await import("../channels/email")
  for (const inbox of imapInboxes) {
    try {
      await syncImapInbox(inbox)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      await db
        .update(schema.inboxes)
        .set({ lastError: `Couldn't check for new email: ${reason}`.slice(0, 500), lastErrorAt: new Date() })
        .where(eq(schema.inboxes.id, inbox.id))
    }
  }
}

async function refreshInstagramTokens(workspaceId: string) {
  const inboxes = await db.select().from(schema.inboxes).where(and(eq(schema.inboxes.workspaceId, workspaceId), eq(schema.inboxes.channel, "instagram")))
  if (!inboxes.length) return
  const { refreshInstagramToken } = await import("../channels/instagram")
  for (const inbox of inboxes) await refreshInstagramToken(inbox).catch((error) => console.error("[tick] instagram token:", error))
}

/** Housekeeping that isn't tied to one workspace (called from the cron job). */
export async function pruneOldData() {
  await db.delete(schema.events).where(lt(schema.events.createdAt, sql`now() - interval '2 days'`))
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, sql`now()`))
  await db.delete(schema.rateLimits).where(lt(schema.rateLimits.resetAt, sql`now() - interval '1 hour'`))
  await db.delete(schema.passwordResets).where(lt(schema.passwordResets.expiresAt, sql`now() - interval '1 day'`))
  await db.delete(schema.notifications).where(lt(schema.notifications.createdAt, sql`now() - interval '90 days'`))
  await db
    .delete(schema.webhookDeliveries)
    .where(and(ne(schema.webhookDeliveries.status, "pending"), lt(schema.webhookDeliveries.createdAt, sql`now() - interval '30 days'`)))
  // Uploads that were never attached to a message.
  const orphans = await db
    .select({ id: schema.files.id })
    .from(schema.files)
    .where(and(isNull(schema.files.messageId), eq(schema.files.kind, "attachment"), lt(schema.files.createdAt, sql`now() - interval '1 day'`)))
    .limit(500)
  const { deleteFiles } = await import("../storage")
  await deleteFiles(orphans.map((file) => file.id))
}
