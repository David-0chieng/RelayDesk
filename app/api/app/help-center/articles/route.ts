import { z } from "zod"

import { json, parse, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { appUrl } from "@/lib/server/env"
import { articleSchema } from "@/lib/server/settings-schemas"
import { listArticles, saveArticle } from "@/lib/server/services/help-center"

const filters = z.object({
  q: z.string().max(200).optional(),
  status: z.enum(["draft", "published"]).optional(),
  category: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
})

/** Admins see every article; agents only published ones (for linking them in replies). */
export const GET = route(async (request) => {
  const { session } = await agentContext(request)
  const input = parse(filters, Object.fromEntries(new URL(request.url).searchParams))
  const items = await listArticles(session.workspace.id, {
    q: input.q,
    status: session.role === "admin" ? input.status : "published",
    categoryId: input.category,
    limit: input.limit,
  })
  const base = `${appUrl()}/help/${session.workspace.slug}/articles`
  return json(items.map((item) => ({ ...item, url: `${base}/${item.slug}` })))
})

export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveArticle(session.workspace.id, session.user.id, null, await readJson(request, articleSchema))
  return json({ id }, { status: 201 })
})
