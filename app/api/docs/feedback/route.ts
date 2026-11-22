import { and, eq, gt, isNull } from "drizzle-orm"
import { NextResponse } from "next/server"
import { z } from "zod"

import { readSignedValue, signValue } from "@/lib/server/crypto"
import { db, schema } from "@/lib/server/db"
import { clientIp, rateLimit } from "@/lib/server/rate-limit"
import { docsEntry } from "@/lib/docs/nav"

/**
 * "Was this page helpful?" on every docs page. A vote is stored straight away; a "No" can add a
 * note afterwards with the signed token the vote returns. Read them with:
 *   select page, helpful, comment, created_at from docs_feedback order by created_at desc;
 */

const PURPOSE = "docs-feedback"
const NOTE_WINDOW_MS = 24 * 60 * 60 * 1000

const vote = z.object({
  page: z.string().max(200),
  helpful: z.boolean(),
  comment: z.string().trim().max(2000).optional(),
})

const note = z.object({
  token: z.string().min(1).max(400),
  comment: z.string().trim().min(1, "Write a note first.").max(2000),
})

const problem = (status: number, error: string) => NextResponse.json({ error }, { status })

async function limited(request: Request) {
  const { allowed } = await rateLimit(`docs-feedback:${clientIp(request.headers)}`, 40, 60 * 60)
  return !allowed
}

export async function POST(request: Request) {
  if (await limited(request)) return problem(429, "That's a lot of answers from one network. Try again in an hour.")
  const parsed = vote.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return problem(400, "Send the page and whether it helped.")
  const { page, helpful, comment } = parsed.data
  if (!docsEntry(page)) return problem(404, "There's no docs page at that address.")
  const [row] = await db
    .insert(schema.docsFeedback)
    .values({ page, helpful, comment: comment || null })
    .returning({ id: schema.docsFeedback.id })
  return NextResponse.json({ token: signValue(PURPOSE, row.id) }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (await limited(request)) return problem(429, "That's a lot of answers from one network. Try again in an hour.")
  const parsed = note.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return problem(400, parsed.error.issues[0]?.message ?? "Send the token and a note.")
  const id = readSignedValue(PURPOSE, parsed.data.token)
  if (!id || !z.uuid().safeParse(id).success) return problem(400, "That answer couldn't be found.")
  const [row] = await db
    .update(schema.docsFeedback)
    .set({ comment: parsed.data.comment })
    .where(and(eq(schema.docsFeedback.id, id), isNull(schema.docsFeedback.comment), gt(schema.docsFeedback.createdAt, new Date(Date.now() - NOTE_WINDOW_MS))))
    .returning({ id: schema.docsFeedback.id })
  if (!row) return problem(409, "This answer already has a note, or it's too old to add one.")
  return NextResponse.json({ ok: true })
}
