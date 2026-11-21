import { z } from "zod"

import { RATINGS } from "@/lib/shared/csat"
import { parse, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { appUrl } from "@/lib/server/env"
import { reportScope } from "@/lib/server/report-params"
import { csatResponseRows } from "@/lib/server/services/analytics"

const EXPORT_LIMIT = 20_000

const options = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  comments: z.enum(["0", "1"]).optional(),
})

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Every rating in the period as a spreadsheet, newest first. */
export const GET = route(async (request) => {
  const context = await agentContext(request)
  const scope = reportScope(request, context)
  const input = parse(options, Object.fromEntries(new URL(request.url).searchParams))
  const responses = await csatResponseRows(scope, { rating: input.rating, withComments: input.comments === "1", limit: EXPORT_LIMIT })
  const stamp = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: scope.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .format(new Date(iso))
      .replace(",", "")
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: scope.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
  const lines = [
    ["Date", "Rating", "Rating label", "Comment", "Customer", "Customer email", "Agent", "Inbox", "Conversation", "Link"].join(","),
    ...responses.map((row) =>
      [
        stamp(row.createdAt),
        row.rating,
        RATINGS.find((item) => item.value === row.rating)?.label ?? "",
        row.comment,
        row.contact?.name ?? "",
        row.contact?.email ?? "",
        row.agent?.name ?? "",
        row.inbox?.name ?? "",
        `#${row.conversationNumber}`,
        `${appUrl()}/inbox?c=${row.conversationNumber}`,
      ]
        .map(cell)
        .join(",")
    ),
  ]
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relaydesk-satisfaction-${day(scope.from)}.csv"`,
      "Cache-Control": "no-store",
    },
  })
})
