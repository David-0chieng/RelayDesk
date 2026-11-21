import { widgetConfig, widgetInbox } from "@/lib/server/services/widget"

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60",
}

/** Launcher look for widget.js, fetched from the customer's website (hence open CORS). */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const inbox = await widgetInbox(token)
  if (!inbox || !inbox.enabled) return Response.json({ error: "Not found" }, { status: 404, headers: CORS })
  const config = widgetConfig(inbox)
  return Response.json({ color: config.color, position: config.position, title: config.title }, { headers: CORS })
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
}
