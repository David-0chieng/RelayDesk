import { inArray } from "drizzle-orm"
import { z } from "zod"

import { CONVERSATION_STATUSES, PRIORITIES } from "@/lib/shared/types"
import { badRequest, json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { db, schema } from "@/lib/server/db"
import { setConversationLabels, updateConversation } from "@/lib/server/services/conversations"
import { findVisibleConversation } from "@/lib/server/services/queries"

const bulkSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  patch: z
    .object({
      status: z.enum(CONVERSATION_STATUSES).optional(),
      snoozedUntil: z.iso.datetime({ offset: true }).nullable().optional(),
      priority: z.enum(PRIORITIES).optional(),
      assigneeId: z.uuid().nullable().optional(),
      teamId: z.uuid().nullable().optional(),
    })
    .strict()
    .default({}),
  addLabelIds: z.array(z.uuid()).max(20).default([]),
  removeLabelIds: z.array(z.uuid()).max(20).default([]),
})

/** One change applied to many conversations: resolve, snooze, assign, label. */
export const POST = route(async (request) => {
  const { session, visible, actor } = await agentContext(request)
  const input = await readJson(request, bulkSchema)
  if (!Object.keys(input.patch).length && !input.addLabelIds.length && !input.removeLabelIds.length) {
    throw badRequest("Choose what to change.")
  }
  const workspaceId = session.workspace.id
  const labelRows = input.addLabelIds.length || input.removeLabelIds.length
    ? await db
        .select({ conversationId: schema.conversationLabels.conversationId, labelId: schema.conversationLabels.labelId })
        .from(schema.conversationLabels)
        .where(inArray(schema.conversationLabels.conversationId, input.ids))
    : []

  const failed: { id: string; error: string }[] = []
  let updated = 0
  for (const id of input.ids) {
    try {
      const { conversation } = await findVisibleConversation(session, visible, id)
      if (Object.keys(input.patch).length) {
        await updateConversation({ workspaceId, conversationId: conversation.id, actor, patch: input.patch })
      }
      if (input.addLabelIds.length || input.removeLabelIds.length) {
        const current = new Set(labelRows.filter((row) => row.conversationId === conversation.id).map((row) => row.labelId))
        input.addLabelIds.forEach((labelId) => current.add(labelId))
        input.removeLabelIds.forEach((labelId) => current.delete(labelId))
        await setConversationLabels({ workspaceId, conversationId: conversation.id, actor, labelIds: [...current] })
      }
      updated++
    } catch (error) {
      failed.push({ id, error: error instanceof Error ? error.message : "Couldn't update this conversation." })
    }
  }
  return json({ updated, failed })
})
