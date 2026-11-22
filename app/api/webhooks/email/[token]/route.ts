import { ingestEmail } from "@/lib/server/channels/email"
import { rawEmailFromRequest } from "@/lib/server/channels/inbound-email"
import { inboxByPublicToken } from "@/lib/server/services/inboxes"
import { nudgeTick } from "@/lib/server/services/tick"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Inbound email from a forwarding service, as the raw RFC 822 message. Accepts:
 *  - the raw message as the body (message/rfc822 or text/plain), e.g. from a Cloudflare Email Worker
 *  - form posts with the raw message in `email` (SendGrid Inbound Parse, "raw" mode) or `body-mime` (Mailgun)
 *  - Postmark's JSON with "Include raw email content" turned on (`RawEmail`)
 * The unguessable token in the URL is the credential, so keep the URL private.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const inbox = await inboxByPublicToken((await params).token, ["email"])
  if (!inbox) return Response.json({ error: "Not found" }, { status: 404 })
  if (!inbox.enabled) return Response.json({ status: "ignored", reason: "Inbox is turned off" })

  const read = await rawEmailFromRequest(request)
  if ("error" in read) return Response.json({ error: read.error }, { status: read.status })
  const raw = read.raw
  if (!raw.toString("latin1").trim()) return Response.json({ error: "Empty message" }, { status: 400 })

  try {
    const result = await ingestEmail(inbox, raw)
    nudgeTick(inbox.workspaceId)
    return Response.json(result)
  } catch (error) {
    console.error(`[webhook] email inbox ${inbox.id} failed:`, error)
    return Response.json({ error: "Couldn't process this message" }, { status: 500 })
  }
}
