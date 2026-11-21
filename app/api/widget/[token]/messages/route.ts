import { headers } from "next/headers"
import { eq, inArray } from "drizzle-orm"
import { z } from "zod"

import { badRequest, json, readJson, route } from "@/lib/server/api"
import { db, schema } from "@/lib/server/db"
import { ingestIncoming } from "@/lib/server/services/conversations"
import { loadMembers } from "@/lib/server/services/context"
import { widgetMessageDTO } from "@/lib/server/services/serialize"
import { assertVisitorMayWrite, latestVisitorConversation, pageMeta, visitorIdentity, widgetConfig } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

const input = z.object({
  visitorToken: z.string().max(1000),
  body: z.string().max(5000).default(""),
  fileIds: z.array(z.uuid()).max(5).default([]),
  name: z.string().trim().max(80).optional(),
  email: z.email().max(200).optional(),
  page: z.object({ url: z.string().max(2000).optional(), title: z.string().max(500).optional(), referrer: z.string().max(2000).optional() }).optional(),
})

/** A visitor sends a message. Their first message creates the contact and the conversation. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const data = await readJson(request, input)
  const { inbox, visitorId, visitor } = await widgetContext(token, data.visitorToken, { key: "message", perMinute: 20 })
  assertVisitorMayWrite(inbox, visitor)
  if (!data.body.trim() && !data.fileIds.length) throw badRequest("Write a message first.")

  const config = widgetConfig(inbox)
  const identity = await visitorIdentity(inbox.id, visitorId)
  // Signed-in visitors are already known to the website, so the pre-chat form doesn't apply.
  if (!identity && !visitor.verified && config.preChat.enabled && config.preChat.requireEmail && !data.email) {
    throw badRequest("Add your email so we can reply if you leave.", { email: "Enter your email address." })
  }

  // Continue the visitor's open conversation; once it's resolved, the next message starts a new one.
  const latest = identity ? await latestVisitorConversation(identity.identityId) : null
  const conversationId = latest && latest.status !== "resolved" ? latest.id : null

  const result = await ingestIncoming({
    workspaceId: inbox.workspaceId,
    inbox,
    sourceId: visitorId,
    contact: { name: data.name ?? null, email: data.email ?? null, identifier: visitor.identifier },
    body: data.body.trim(),
    fileIds: data.fileIds,
    conversationId,
    mode: conversationId ? "thread" : "new",
    meta: pageMeta(data.page ?? {}, (await headers()).get("user-agent")),
  })

  const [message] = await db.select().from(schema.messages).where(eq(schema.messages.id, result.messageId))
  const files = await db.select().from(schema.files).where(inArray(schema.files.messageId, [message.id]))
  const members = await loadMembers(inbox.workspaceId)
  return json(
    {
      conversation: { id: result.conversationId, status: "open" },
      message: widgetMessageDTO(message, files, new Map(members.map((member) => [member.id, member]))),
    },
    { status: 201 }
  )
})
