import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { badRequest, json, readJson, route } from "@/lib/server/api"
import { db, schema } from "@/lib/server/db"
import { submitCsat } from "@/lib/server/services/csat"
import { visitorIdentity } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

/** The visitor rates the help they got, from the survey inside the chat. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const data = await readJson(
    request,
    z.object({ visitorToken: z.string().max(1000), conversationId: z.uuid(), rating: z.number().int().min(1).max(5), comment: z.string().max(2000).default("") })
  )
  const { inbox, visitorId } = await widgetContext(token, data.visitorToken, { key: "csat", perMinute: 10 })
  const identity = await visitorIdentity(inbox.id, visitorId)
  const [conversation] = identity
    ? await db
        .select({ id: schema.conversations.id })
        .from(schema.conversations)
        .where(and(eq(schema.conversations.id, data.conversationId), eq(schema.conversations.contactIdentityId, identity.identityId)))
    : []
  if (!conversation) throw badRequest("We couldn't find that conversation.")
  const saved = await submitCsat(conversation.id, data.rating, data.comment)
  if (!saved) throw badRequest("This survey has closed.")
  return json({ ok: true })
})
