import { MAX_IMPORT_BYTES } from "@/lib/shared/contact-import"
import { badRequest, json, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { importContacts } from "@/lib/server/services/contacts"

/** Excel's plain "CSV" is saved in the computer's legacy code page, not UTF-8. */
function decode(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder("windows-1252").decode(bytes)
  }
}

/** Admins import a customer list from a CSV file (multipart field "file"). */
export const POST = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const form = await request.formData().catch(() => null)
  const file = form?.get("file")
  if (!(file instanceof File)) throw badRequest("Choose a CSV file to import.")
  if (file.size > MAX_IMPORT_BYTES) throw badRequest("That file is too big. Import up to 4 MB at a time.")
  if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) throw badRequest("Save the spreadsheet as CSV first (File → Save as → CSV), then import that.")
  return json(await importContacts(session.workspace.id, decode(await file.arrayBuffer())))
})
