import { route } from "@/lib/server/api"
import { latestEventId } from "@/lib/server/realtime/publish"
import { eventStream, startCursor } from "@/lib/server/realtime/stream"
import { maybeRunTick } from "@/lib/server/services/tick"
import { visitorIdentity } from "@/lib/server/services/widget"
import { widgetContext } from "@/lib/server/widget-context"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/** Live replies, typing and status changes for one visitor. */
export const GET = route<{ token: string }>(async (request, { params }) => {
  const { token } = await params
  const url = new URL(request.url)
  const { inbox, visitorId } = await widgetContext(token, url.searchParams.get("visitor"))
  const identity = await visitorIdentity(inbox.id, visitorId)
  // Nothing to stream until the visitor has written; 204 tells EventSource not to reconnect.
  if (!identity) return new Response(null, { status: 204 })
  const audience = `visitor:${identity.identityId}`
  return eventStream({
    request,
    workspaceId: inbox.workspaceId,
    cursor: startCursor(request) ?? (await latestEventId(inbox.workspaceId)),
    accepts: (event) => event.audience === audience,
    tick: async () => {
      await maybeRunTick(inbox.workspaceId)
    },
  })
})
