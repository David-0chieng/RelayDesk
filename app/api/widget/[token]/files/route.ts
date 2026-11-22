import { HttpError, badRequest, json, route } from "@/lib/server/api"
import { attachmentDTO } from "@/lib/server/services/serialize"
import { assertVisitorMayWrite, visitorIdentity } from "@/lib/server/services/widget"
import { MAX_UPLOAD_BYTES, storeFile } from "@/lib/server/storage"
import { isVisitorFileType, VISITOR_FILE_HELP } from "@/lib/shared/uploads"
import { widgetContext } from "@/lib/server/widget-context"

/** A visitor attaches a file to their next message. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const form = await request.formData().catch(() => null)
  if (!form) throw badRequest("Choose a file to send.")
  const { inbox, visitorId, visitor } = await widgetContext(token, String(form.get("visitorToken") ?? ""), { key: "upload", perMinute: 6 })
  assertVisitorMayWrite(inbox, visitor)
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) throw badRequest("Choose a file to send.")
  if (file.size > MAX_UPLOAD_BYTES) throw badRequest("Files can be up to 4 MB.")
  if (!isVisitorFileType(file.type)) throw new HttpError(415, VISITOR_FILE_HELP)

  // A visitor who hasn't written yet doesn't have a contact; their first message comes first.
  const identity = await visitorIdentity(inbox.id, visitorId)
  if (!identity) throw badRequest("Send a message first, then attach your file.")

  const stored = await storeFile({
    workspaceId: inbox.workspaceId,
    data: Buffer.from(await file.arrayBuffer()),
    fileName: file.name,
    contentType: file.type,
    uploadedByContactId: identity.contactId,
  })
  return json(attachmentDTO(stored), { status: 201 })
})
