import { eq } from "drizzle-orm"
import { z } from "zod"

import { CONVERSATION_STATUSES, PRIORITIES } from "@/lib/shared/types"
import { badRequest, readJson } from "@/lib/server/api"
import { apiRoute, json, methodNotAllowed } from "@/lib/server/api-v1"
import { db, schema } from "@/lib/server/db"
import { setConversationLabels, updateConversation } from "@/lib/server/services/conversations"
import { findVisibleConversation, getConversation } from "@/lib/server/services/queries"

/** A conversation by id or by its number (#42 → 42). */
export const GET = apiRoute<{ id: string }>(async (_request, api, { id }) => json(await getConversation(api.viewer, api.visible, id)), { resource: "conversations" })

const patchSchema = z
  .object({
    status: z.enum(CONVERSATION_STATUSES).optional(),
    snoozedUntil: z.iso.datetime({ offset: true }).nullable().optional(),
    priority: z.enum(PRIORITIES).optional(),
    assigneeId: z.uuid().nullable().optional(),
    teamId: z.uuid().nullable().optional(),
    /** Replaces the labels. Names or ids. */
    labels: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    authorId: z.uuid().optional(),
  })
  .strict()

export const PATCH = apiRoute<{ id: string }>(async (request, api, { id }) => {
  const { labels, authorId, ...patch } = await readJson(request, patchSchema)
  const workspaceId = api.viewer.workspace.id
  const { conversation } = await findVisibleConversation(api.viewer, api.visible, id)
  const actor = await api.actorFor(authorId, conversation.inboxId)
  // Check everything before changing anything, so a bad label doesn't leave a half-applied update.
  let labelIds: string[] | null = null
  if (labels) {
    const all = await db.select({ id: schema.labels.id, name: schema.labels.name }).from(schema.labels).where(eq(schema.labels.workspaceId, workspaceId))
    labelIds = labels.map((wanted) => {
      const match = all.find((label) => label.id === wanted || label.name.toLowerCase() === wanted.toLowerCase())
      if (!match) throw badRequest(`There's no label called “${wanted}”. Create it in Settings → Labels first.`, { labels: "Unknown label." })
      return match.id
    })
  }
  if (Object.keys(patch).length) await updateConversation({ workspaceId, conversationId: conversation.id, actor, patch })
  if (labelIds) await setConversationLabels({ workspaceId, conversationId: conversation.id, actor, labelIds: [...new Set(labelIds)] })
  return json(await getConversation(api.viewer, api.visible, conversation.id))
}, { resource: "conversations" })

// Anything else gets a JSON 405 with an Allow header, like every other API error.
const notAllowed = methodNotAllowed(["GET", "PATCH"])
export const POST = notAllowed
export const PUT = notAllowed
export const DELETE = notAllowed
