import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { categorySchema } from "@/lib/server/settings-schemas"
import { deleteCategory, moveCategory, saveCategory } from "@/lib/server/services/help-center"

/** Rename/describe a category, or move it with {"move": "up" | "down"}. */
export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const { id } = await params
  const input = await readJson(request, z.union([z.object({ move: z.enum(["up", "down"]) }), categorySchema]))
  if ("move" in input) await moveCategory(session.workspace.id, id, input.move)
  else await saveCategory(session.workspace.id, id, input)
  return json({ ok: true })
})

/** Its articles stay, without a category. */
export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteCategory(session.workspace.id, (await params).id)
  return json({ ok: true })
})
