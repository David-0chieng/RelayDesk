import { badRequest, json, notFound, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { listWhatsAppTemplates } from "@/lib/server/channels/whatsapp"
import { WHATSAPP_TEMPLATES } from "@/lib/server/demo/content"
import { getInbox } from "@/lib/server/services/inboxes"

/** Approved WhatsApp message templates for an inbox (fetched live from Meta). */
export const GET = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const inbox = await getInbox(session.workspace.id, (await params).id)
  if (!inbox || (session.role !== "admin" && !visible.includes(inbox.id))) throw notFound("That inbox")
  if (inbox.channel !== "whatsapp") throw badRequest("Templates are only for WhatsApp inboxes.")
  // The demo's WhatsApp number isn't real, so it shows sample templates instead of asking Meta.
  if (session.workspace.demo) return json(WHATSAPP_TEMPLATES)
  return json(await listWhatsAppTemplates(inbox))
})
