import { badRequest, json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { MAX_UPLOAD_BYTES, storeFile } from "@/lib/server/storage"
import { attachmentDTO } from "@/lib/server/services/serialize"

/** Uploads one file; its id is then sent along with a message. */
export const POST = route(async (request) => {
  const { session } = await agentContext(request)
  const length = Number(request.headers.get("content-length") ?? 0)
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) throw badRequest("Files can be up to 4 MB.")
  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File)) throw badRequest("Choose a file to upload.")
  if (file.size > MAX_UPLOAD_BYTES) throw badRequest("Files can be up to 4 MB.")
  if (file.size === 0) throw badRequest("That file is empty.")
  const kind = form?.get("kind") === "avatar" ? "avatar" : form?.get("kind") === "article" ? "article" : "attachment"
  const stored = await storeFile({
    workspaceId: session.workspace.id,
    data: Buffer.from(await file.arrayBuffer()),
    fileName: file.name,
    contentType: file.type || "application/octet-stream",
    kind,
    uploadedByUserId: session.user.id,
  })
  return json(attachmentDTO(stored), { status: 201 })
})
