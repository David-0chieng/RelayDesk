import "server-only"

import { and, eq, sql } from "drizzle-orm"

import { readSignedValue, signValue } from "../crypto"
import { db, schema } from "../db"
import { appUrl } from "../env"
import { publish } from "../realtime/publish"
import { loadMembers, loadWorkspace } from "./context"
import { insertAutomatedReply, messageEvents } from "./conversations"
import { Effects } from "./effects"
import { replyWindow } from "./serialize"

/** Surveys can be answered for 14 days after they're sent. */
export const SURVEY_DAYS = 14

export const surveyToken = (conversationId: string) => signValue("csat", conversationId)
export const conversationFromSurveyToken = (token: string) => readSignedValue("csat", token)
export const surveyUrl = (conversationId: string) => `${appUrl()}/survey/${encodeURIComponent(surveyToken(conversationId))}`

/**
 * Sent once per conversation, after it's resolved. The widget shows the rating inline; other
 * channels get a short message with a link to the survey page.
 */
export async function sendCsatSurvey(conversationId: string) {
  const effects = new Effects()
  await db.transaction(async (tx) => {
    const [conversation] = await tx.select().from(schema.conversations).where(eq(schema.conversations.id, conversationId)).for("update")
    if (!conversation || conversation.csatSentAt || conversation.status !== "resolved") return
    const [inbox] = await tx.select().from(schema.inboxes).where(eq(schema.inboxes.id, conversation.inboxId))
    const [contact] = await tx.select().from(schema.contacts).where(eq(schema.contacts.id, conversation.contactId))
    if (!inbox || !contact || contact.blocked) return
    if (!replyWindow(conversation, inbox.channel, inbox.config, "automatic").open) return
    const workspace = await loadWorkspace(conversation.workspaceId, tx)
    if (!workspace.settings.csat.enabled) return

    const members = await loadMembers(conversation.workspaceId, tx)
    const question = workspace.settings.csat.question
    const text = inbox.channel === "widget" ? question : `${question} It takes a few seconds: ${surveyUrl(conversation.id)}`
    const events: Parameters<typeof publish>[2] = []
    const message = await insertAutomatedReply(tx, conversation, inbox.channel, text, members, events, {
      csat: { rating: null, comment: null },
    })
    await tx.update(schema.conversations).set({ csatSentAt: new Date() }).where(eq(schema.conversations.id, conversation.id))
    await publish(tx, conversation.workspaceId, events)
    if (inbox.channel !== "widget") effects.deliver.push({ messageId: message.id, channel: inbox.channel })
  })
  effects.run()
}

export async function submitCsat(conversationId: string, rating: number, comment: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Rating must be 1 to 5")
  const effects = new Effects()
  const saved = await db.transaction(async (tx) => {
    const [conversation] = await tx.select().from(schema.conversations).where(eq(schema.conversations.id, conversationId))
    if (!conversation?.csatSentAt) return null
    if (Date.now() - conversation.csatSentAt.getTime() > SURVEY_DAYS * 86_400_000) return null

    await tx
      .insert(schema.csatResponses)
      .values({
        workspaceId: conversation.workspaceId,
        conversationId,
        contactId: conversation.contactId,
        assigneeId: conversation.assigneeId,
        inboxId: conversation.inboxId,
        rating,
        comment: comment.slice(0, 2000),
      })
      .onConflictDoUpdate({
        target: schema.csatResponses.conversationId,
        set: { rating, comment: comment.slice(0, 2000), updatedAt: new Date() },
      })

    // Reflect the answer on the survey message so both sides see it.
    const [surveyMessage] = await tx
      .select()
      .from(schema.messages)
      .where(and(eq(schema.messages.conversationId, conversationId), sql`${schema.messages.attributes} ? 'csat'`))
      .orderBy(sql`${schema.messages.createdAt} desc`)
      .limit(1)
    if (surveyMessage) {
      const [updated] = await tx
        .update(schema.messages)
        .set({ attributes: { ...surveyMessage.attributes, csat: { rating, comment: comment.slice(0, 2000) } } })
        .where(eq(schema.messages.id, surveyMessage.id))
        .returning()
      const members = await loadMembers(conversation.workspaceId, tx)
      await publish(tx, conversation.workspaceId, await messageEvents(tx, conversation, updated, members, "message.updated"))
    }
    effects.webhooks.push({
      workspaceId: conversation.workspaceId,
      event: "csat_submitted",
      payload: { conversationId, conversationNumber: conversation.number, rating, comment },
    })
    return true
  })
  effects.run()
  return Boolean(saved)
}
