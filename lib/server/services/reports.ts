import "server-only"

import { businessSecondsBetween } from "@/lib/shared/business-hours"

import { schema, type Tx } from "../db"
import type { WorkspaceInfo } from "./context"

type ConversationRow = typeof schema.conversations.$inferSelect

function durations(workspace: WorkspaceInfo, start: Date, end: Date) {
  return {
    value: Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000)),
    valueBusinessHours: businessSecondsBetween(start, end, workspace.settings.businessHours, workspace.timezone),
  }
}

/**
 * Called when a person (not an automation) replies to the customer. The first reply records the
 * first response time; later replies record how long the customer waited since writing.
 */
export async function recordReplyMetrics(tx: Tx, workspace: WorkspaceInfo, conversation: ConversationRow, replierId: string | null, at: Date) {
  if (!conversation.firstReplyAt) {
    await tx.insert(schema.reportEvents).values({
      workspaceId: workspace.id,
      name: "first_response",
      conversationId: conversation.id,
      inboxId: conversation.inboxId,
      userId: replierId,
      teamId: conversation.teamId,
      startedAt: conversation.createdAt,
      endedAt: at,
      ...durations(workspace, conversation.createdAt, at),
    })
  } else if (conversation.waitingSince) {
    await tx.insert(schema.reportEvents).values({
      workspaceId: workspace.id,
      name: "reply",
      conversationId: conversation.id,
      inboxId: conversation.inboxId,
      userId: replierId,
      teamId: conversation.teamId,
      startedAt: conversation.waitingSince,
      endedAt: at,
      ...durations(workspace, conversation.waitingSince, at),
    })
  }
}

/** Resolution time is the conversation's age when resolved, credited to the assignee. */
export async function recordResolution(tx: Tx, workspace: WorkspaceInfo, conversation: ConversationRow, at: Date) {
  await tx.insert(schema.reportEvents).values({
    workspaceId: workspace.id,
    name: "resolution",
    conversationId: conversation.id,
    inboxId: conversation.inboxId,
    userId: conversation.assigneeId,
    teamId: conversation.teamId,
    startedAt: conversation.createdAt,
    endedAt: at,
    ...durations(workspace, conversation.createdAt, at),
  })
}
