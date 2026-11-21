import { and, eq, sql } from "drizzle-orm"
import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { db, schema } from "@/lib/server/db"
import { visitorIdentity } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

/**
 * The visitor tells us their name or email after they've started chatting (e.g. so we can
 * follow up by email). Only fills in blanks: a visitor can't overwrite details an agent entered.
 */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const data = await readJson(
    request,
    z.object({ visitorToken: z.string().max(1000), name: z.string().trim().min(1).max(80).optional(), email: z.email().max(200).optional() })
  )
  const { inbox, visitorId } = await widgetContext(token, data.visitorToken, { key: "contact", perMinute: 10 })
  const identity = await visitorIdentity(inbox.id, visitorId)
  if (!identity) return json({ ok: false })
  const [contact] = await db
    .update(schema.contacts)
    .set({
      ...(data.name ? { name: sql`case when ${schema.contacts.name} = '' then ${data.name} else ${schema.contacts.name} end` } : {}),
      ...(data.email ? { email: sql`coalesce(${schema.contacts.email}, ${data.email.toLowerCase()})` } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.contacts.id, identity.contactId), eq(schema.contacts.workspaceId, inbox.workspaceId)))
    .returning({ name: schema.contacts.name, email: schema.contacts.email })
  return json({ ok: true, contact })
})
