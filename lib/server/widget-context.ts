import "server-only"

import { headers } from "next/headers"

import { HttpError, notFound } from "./api"
import { clientIp, rateLimit } from "./rate-limit"
import { visitorFromToken, widgetInbox } from "./services/widget"

/** Resolves the widget inbox from the URL token and the visitor from their signed token. */
export async function widgetContext(token: string, visitorToken: string | null | undefined, limits?: { key: string; perMinute: number }) {
  const inbox = await widgetInbox(token)
  if (!inbox || !inbox.enabled) throw notFound("This chat")
  const visitor = visitorFromToken(inbox, visitorToken)
  if (!visitor) throw new HttpError(401, "Your chat session expired. Reload the page to start again.")
  const { visitorId } = visitor
  if (limits) {
    const ip = clientIp(await headers())
    const [byVisitor, byIp] = await Promise.all([
      rateLimit(`widget:${limits.key}:v:${visitorId}`, limits.perMinute, 60),
      rateLimit(`widget:${limits.key}:ip:${ip}`, limits.perMinute * 4, 60),
    ])
    if (!byVisitor.allowed || !byIp.allowed) throw new HttpError(429, "You're sending messages very quickly. Wait a moment and try again.")
  }
  return { inbox, visitorId, visitor }
}
