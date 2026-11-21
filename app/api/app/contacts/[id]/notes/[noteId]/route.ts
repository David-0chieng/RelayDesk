import { json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { deleteNote } from "@/lib/server/services/contacts"

export const DELETE = route<{ id: string; noteId: string }>(async (request, { params }) => {
  const { session } = await agentContext(request)
  const { id, noteId } = await params
  await deleteNote(session, id, noteId)
  return json({ ok: true })
})
