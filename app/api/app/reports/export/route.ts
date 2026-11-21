import { route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { reportScope } from "@/lib/server/report-params"
import { teamReport } from "@/lib/server/services/analytics"

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
const minutes = (seconds: number | null) => (seconds === null ? "" : (seconds / 60).toFixed(1))

/** The report as a spreadsheet: agents, channels and labels, times in minutes. */
export const GET = route(async (request) => {
  const context = await agentContext(request)
  const scope = reportScope(request, context)
  const report = await teamReport(scope)
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: scope.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso))
  const lines: string[] = [
    `RelayDesk report for ${context.session.workspace.name}`,
    `From ${day(report.range.from)} to ${day(new Date(new Date(report.range.to).getTime() - 1).toISOString())} (${scope.timezone})${scope.businessHours ? ", business hours only" : ""}`,
    "",
    ["Agent", "Handled", "Resolved", "Resolution rate %", "Median first reply (min)", "Median time to resolve (min)", "Satisfaction %", "Open now"].join(","),
    ...report.agents.map((agent) =>
      [agent.name, agent.handled, agent.resolved, agent.handled ? Math.round((agent.resolved / agent.handled) * 100) : "", minutes(agent.firstReply), minutes(agent.resolution), agent.csat ?? "", agent.openNow]
        .map(cell)
        .join(",")
    ),
    ["Whole team", report.team.handled, report.team.resolved, report.team.handled ? Math.round((report.team.resolved / report.team.handled) * 100) : "", minutes(report.team.firstReply), minutes(report.team.resolution), report.team.csat ?? "", report.team.openNow]
      .map(cell)
      .join(","),
    "",
    ["Channel", "Conversations", "Resolved", "Median first reply (min)", "Satisfaction %"].join(","),
    ...report.channels.map((row) => [row.channel, row.created, row.resolved, minutes(row.firstReply), row.csat ?? ""].map(cell).join(",")),
    "",
    ["Label", "Conversations"].join(","),
    ...report.labels.map((label) => [label.name, label.count].map(cell).join(",")),
  ]
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relaydesk-report-${day(report.range.from)}.csv"`,
      "Cache-Control": "no-store",
    },
  })
})
