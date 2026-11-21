import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { folderSchema } from "@/lib/server/settings-schemas"
import { createFolder, listFolders } from "@/lib/server/services/folders"

export const GET = route(async (request) => {
  const { session, me } = await agentContext(request)
  return json(await listFolders(session.workspace.id, me.id))
})

export const POST = route(async (request) => {
  const { session, me } = await agentContext(request)
  return json(await createFolder(session.workspace.id, me.id, await readJson(request, folderSchema)), { status: 201 })
})
