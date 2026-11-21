import { route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { exportContactsCsv } from "@/lib/server/services/contacts"

export const GET = route(async (request) => {
  const { session, visible } = await agentContext(request)
  const csv = await exportContactsCsv(session, visible)
  const date = new Date().toISOString().slice(0, 10)
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="customers-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  })
})
