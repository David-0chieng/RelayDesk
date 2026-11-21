import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { folderPatchSchema } from "@/lib/server/settings-schemas"
import { deleteFolder, updateFolder } from "@/lib/server/services/folders"

/** Rename a folder, or save the list's current filters into it. */
export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session, me } = await agentContext(request)
  const input = await readJson(request, folderPatchSchema)
  return json(await updateFolder(session.workspace.id, me.id, (await params).id, input))
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session, me } = await agentContext(request)
  await deleteFolder(session.workspace.id, me.id, (await params).id)
  return json({ ok: true })
})
