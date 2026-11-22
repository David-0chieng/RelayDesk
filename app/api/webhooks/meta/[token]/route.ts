import { inboxSecrets } from "@/lib/server/channels/dispatch"
import { validMetaSignature, verificationChallenge } from "@/lib/server/channels/meta"
import { inboxByPublicToken } from "@/lib/server/services/inboxes"
import { nudgeTick } from "@/lib/server/services/tick"

export const dynamic = "force-dynamic"

interface MetaSecrets {
  appSecret: string
  verifyToken: string
}

/** Meta calls this once when you save the webhook URL, to check it's really yours. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const inbox = await inboxByPublicToken((await params).token, ["whatsapp", "messenger", "instagram"])
  if (!inbox) return new Response("Not found", { status: 404 })
  const challenge = verificationChallenge(new URL(request.url), inboxSecrets<MetaSecrets>(inbox).verifyToken)
  if (!challenge) return new Response("Verify token doesn't match", { status: 403 })
  return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain" } })
}

/**
 * Incoming messages and delivery receipts. The body is checked against the app secret before
 * anything is read. Messages are processed before answering, so if something fails Meta retries;
 * repeated deliveries are recognised by their message id and ignored.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const inbox = await inboxByPublicToken((await params).token, ["whatsapp", "messenger", "instagram"])
  if (!inbox) return new Response("Not found", { status: 404 })
  const raw = await request.text()
  if (!validMetaSignature(raw, request.headers.get("x-hub-signature-256"), inboxSecrets<MetaSecrets>(inbox).appSecret)) {
    return new Response("Invalid signature", { status: 401 })
  }
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response("Invalid JSON", { status: 400 })
  }
  if (!inbox.enabled) return new Response("EVENT_RECEIVED", { status: 200 })

  try {
    if (inbox.channel === "whatsapp") {
      const { handleWhatsAppWebhook } = await import("@/lib/server/channels/whatsapp")
      await handleWhatsAppWebhook(inbox, payload as Parameters<typeof handleWhatsAppWebhook>[1])
    } else if (inbox.channel === "messenger") {
      const { handleMessengerWebhook } = await import("@/lib/server/channels/messenger")
      await handleMessengerWebhook(inbox, payload as Parameters<typeof handleMessengerWebhook>[1])
    } else {
      const { handleInstagramWebhook } = await import("@/lib/server/channels/instagram")
      await handleInstagramWebhook(inbox, payload as Parameters<typeof handleInstagramWebhook>[1])
    }
  } catch (error) {
    console.error(`[webhook] ${inbox.channel} inbox ${inbox.id} failed:`, error)
    return new Response("Temporary error", { status: 500 })
  }
  nudgeTick(inbox.workspaceId)
  return new Response("EVENT_RECEIVED", { status: 200 })
}
