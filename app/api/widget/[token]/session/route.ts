import { headers } from "next/headers"
import { z } from "zod"

import { HttpError, json, notFound, readJson, route } from "@/lib/server/api"
import { appUrl } from "@/lib/server/env"
import { clientIp, rateLimit } from "@/lib/server/rate-limit"
import {
  adoptAnonymousVisitor,
  newVerifiedToken,
  newVisitorToken,
  originAllowed,
  verifyVisitorHash,
  visitorFromToken,
  widgetAvailability,
  widgetConfig,
  widgetInbox,
  widgetState,
  type Visitor,
} from "@/lib/server/services/widget"

const input = z.object({
  visitorToken: z.string().max(1000).nullish(),
  origin: z.string().max(300).nullish(),
  // A signed-in visitor, vouched for by the website's server (identity verification).
  user: z
    .object({
      id: z.string().trim().min(1).max(120),
      hash: z.string().trim().max(128),
      name: z.string().trim().max(80).optional(),
      email: z.string().trim().max(200).optional(),
    })
    .nullish(),
})

/** Starts (or resumes) a visitor's chat session and returns everything the widget shows. */
export const POST = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const inbox = await widgetInbox(token)
  if (!inbox || !inbox.enabled) throw notFound("This chat")
  const { visitorToken, origin, user } = await readJson(request, input)
  const config = widgetConfig(inbox)
  // `origin` is the website the widget is embedded on, as the browser reported it to the iframe.
  if (origin && origin !== new URL(appUrl()).origin && !originAllowed(origin, config.allowedOrigins)) {
    throw new HttpError(403, "Chat isn't turned on for this website.")
  }

  let visitor: Visitor | null = visitorFromToken(inbox, visitorToken)
  let issuedToken = visitor ? (visitorToken ?? null) : null
  // A signed-in session only carries on while the website still says that person is signed in,
  // so someone who signs out (or the next person on a shared computer) starts afresh. The one
  // exception is the chat page opened from a link we emailed the customer, where no website is around.
  const fromEmailLink = visitor?.viaLink && !user
  if (visitor?.verified && !fromEmailLink && visitor.identifier !== user?.id) {
    visitor = null
    issuedToken = null
  }

  let failed = false
  if (user && config.identity.enabled) {
    if (verifyVisitorHash(inbox, user.id, user.hash)) {
      if (!visitor?.verified) {
        if (visitor) await adoptAnonymousVisitor(inbox, visitor.visitorId, user.id, { name: user.name, email: user.email })
        visitor = { visitorId: `user:${user.id}`, verified: true, identifier: user.id }
        issuedToken = newVerifiedToken(inbox, user.id)
      }
    } else {
      failed = true
      if (config.identity.required) throw new HttpError(401, "We couldn't confirm who you're signed in as. Reload the page, or sign in again.")
    }
  }

  if (!visitor) {
    const ip = clientIp(await headers())
    if (!(await rateLimit(`widget:session:${ip}`, 60, 3600)).allowed) throw new HttpError(429, "Too many new chats from this network. Try again later.")
    const fresh = newVisitorToken(inbox.id)
    visitor = { visitorId: fresh.visitorId, verified: false, identifier: null }
    issuedToken = fresh.token
  }

  const [state, availability] = await Promise.all([widgetState(inbox, visitor.visitorId), widgetAvailability(inbox)])
  return json({
    visitorToken: issuedToken,
    config: {
      color: config.color,
      title: config.title,
      subtitle: config.subtitle,
      welcome: config.welcome,
      replyTime: config.replyTime,
      preChat: config.preChat,
      position: config.position,
    },
    availability,
    contact: state.contact,
    conversation: state.conversation,
    messages: state.messages,
    lastEventId: state.lastEventId,
    verification: {
      enabled: config.identity.enabled,
      required: config.identity.enabled && config.identity.required,
      verified: visitor.verified,
      failed,
    },
  })
})
