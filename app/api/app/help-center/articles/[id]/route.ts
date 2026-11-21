import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { articleSchema } from "@/lib/server/settings-schemas"
import { deleteArticle, getArticle, saveArticle } from "@/lib/server/services/help-center"

export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  return json(await getArticle(session.workspace.id, (await params).id))
})

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const id = await saveArticle(session.workspace.id, session.user.id, (await params).id, await readJson(request, articleSchema))
  return json({ id })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteArticle(session.workspace.id, (await params).id)
  return json({ ok: true })
})
