"use client"

import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useState } from "react"
import {
  IconArrowDownRight,
  IconArrowRight,
  IconArrowUpRight,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconDownload,
  IconLoader2,
  IconMinus,
} from "@tabler/icons-react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { RATINGS } from "@/lib/shared/csat"
import type { Channel } from "@/lib/shared/types"
import { api, errorMessage, query } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { CHANNEL_NAMES, formatDuration } from "@/lib/client/format"
import { AgentAvatar, ChannelIcon, ContactAvatar } from "@/components/desk/parts"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

/* ───────────── Shapes returned by /api/app/analytics and /api/app/reports ───────────── */

interface Kpis {
  created: number
  firstResponse: number | null
  resolution: number | null
  resolved: number
  csat: number | null
  csatResponses: number
}

interface Overview {
  range: { from: string; to: string; timezone: string }
  kpis: { current: Kpis; previous: Kpis }
  now: { open: number; waiting: number; unassigned: number }
  days: { day: string; created: number; resolved: number; firstResponse: number | null }[]
  channels: { channel: Channel; count: number }[]
  heatmap: { dow: number; hour: number; count: number }[]
}

interface Report {
  range: { from: string; to: string; timezone: string }
  agents: { id: string; name: string; jobTitle: string; avatarUrl: string | null; handled: number; resolved: number; firstReply: number | null; resolution: number | null; csat: number | null; openNow: number }[]
  team: { created: number; handled: number; resolved: number; firstReply: number | null; resolution: number | null; csat: number | null; openNow: number }
  channels: { channel: Channel; created: number; resolved: number; firstReply: number | null; csat: number | null }[]
  labels: { id: string; name: string; color: string; count: number }[]
}

interface CsatSummary {
  responses: number
  positive: number
  satisfaction: number | null
  average: number | null
  sent: number
  answered: number
  responseRate: number | null
  distribution: { rating: number; count: number }[]
}

interface CsatResponse {
  id: string
  rating: number
  comment: string
  createdAt: string
  conversationNumber: number
  contact: { id: string; name: string; email: string | null; avatarUrl: string | null } | null
  agent: { id: string; name: string; avatarUrl: string | null } | null
  inbox: { name: string; channel: Channel } | null
}

interface CsatData {
  range: { from: string; to: string; timezone: string }
  summary: { current: CsatSummary; previous: Pick<CsatSummary, "responses" | "satisfaction" | "responseRate" | "average"> }
  days: { day: string; positive: number; neutral: number; negative: number }[]
  responses: { items: CsatResponse[]; total: number; page: number; pageSize: number }
}

/* ───────────── Period picker (in the URL, so reports can be shared) ───────────── */

const PERIODS = [7, 14, 28, 90] as const

function usePeriod() {
  const search = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const requested = Number(search.get("days"))
  const days = (PERIODS as readonly number[]).includes(requested) ? requested : 7
  const businessHours = search.get("bh") === "1"
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(search.toString())
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const text = next.toString()
    router.replace(`${pathname}${text ? `?${text}` : ""}`, { scroll: false })
  }
  return { days, businessHours, set, search, params: { days, bh: businessHours ? 1 : undefined } }
}

function PeriodControls({ days, businessHours, set, showBusinessHours = true }: ReturnType<typeof usePeriod> & { showBusinessHours?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {showBusinessHours ? (
        <label className="flex items-center gap-2 text-[12.5px] text-desk-ink-2" title="Count only time inside business hours for response and resolution times">
          <Switch
            checked={businessHours}
            onCheckedChange={(checked) => set({ bh: checked ? "1" : null })}
            className="data-checked:bg-brand-500 data-unchecked:bg-[#dfe2ec] dark:data-unchecked:bg-desk-line"
          />
          Business hours only
        </label>
      ) : null}
      <div role="radiogroup" aria-label="Period" className="flex h-9 gap-1 rounded-[10px] bg-desk-subtle p-1">
        {PERIODS.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={days === value}
            onClick={() => set({ days: value === 7 ? null : String(value), page: null })}
            className={cn(
              "rounded-[8px] px-3 text-[12.5px] font-medium whitespace-nowrap text-desk-ink-2 transition-colors hover:text-desk-ink",
              days === value && "bg-desk-surface text-desk-ink shadow-sm"
            )}
          >
            <span className="max-sm:hidden">Last </span>
            {value} days
          </button>
        ))}
      </div>
    </div>
  )
}

function rangeLabel(range: { from: string; to: string; timezone: string }) {
  const format = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: range.timezone })
  return `${format.format(new Date(range.from))} – ${format.format(new Date(new Date(range.to).getTime() - 1))}`
}

const card = "rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]"

function Panel({ title, description, action, children, className }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn(card, "flex min-w-0 flex-col p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-desk-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-[12.5px] text-desk-ink-3">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function PageFrame({ title, description, actions, tabs, children }: { title: string; description: string; actions: React.ReactNode; tabs?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]">
      <div className="mx-auto w-full max-w-[1400px] px-3 pt-5 pb-10 sm:px-5 lg:px-[30px]">
        <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", tabs ? "mb-3" : "mb-5")}>
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold tracking-[-0.015em] text-desk-ink">{title}</h1>
            <p className="mt-1 text-[13px] text-desk-ink-3">{description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
        {tabs}
        {children}
      </div>
    </main>
  )
}

/** Team performance and customer satisfaction share the Reports page; the period carries over. */
function ReportTabs({ days }: { days: number }) {
  const pathname = usePathname()
  const suffix = days === 7 ? "" : `?days=${days}`
  const tabs = [
    { href: "/reports", label: "Team performance" },
    { href: "/reports/satisfaction", label: "Customer satisfaction" },
  ]
  return (
    <nav aria-label="Reports" className="mb-5 flex gap-5 border-b border-desk-line">
      {tabs.map((tab) => {
        const active = pathname === tab.href
        return (
          <Link
            key={tab.href}
            href={`${tab.href}${suffix}`}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-0.5 pb-2.5 text-[13.5px] font-medium transition-colors",
              active ? "border-brand-500 text-desk-ink" : "border-transparent text-desk-ink-3 hover:text-desk-ink"
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}

function Loading({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className={cn(card, "flex flex-col items-center gap-2 px-6 py-16 text-center text-[13px] text-desk-ink-3")}>
      {error ? (
        <>
          <p>{errorMessage(error)}</p>
          <button type="button" onClick={retry} className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
            Try again
          </button>
        </>
      ) : (
        <IconLoader2 className="size-5 animate-spin" />
      )}
    </div>
  )
}

const duration = (seconds: number | null) => (seconds === null ? "—" : formatDuration(seconds))
const change = (current: number | null, previous: number | null) => (current === null || previous === null || previous === 0 ? null : (current - previous) / previous)

function Delta({ value, goodWhen, days }: { value: number | null; goodWhen: "up" | "down" | "neutral"; days: number }) {
  if (value === null) return <p className="mt-2 text-[12px] text-desk-ink-3">Nothing earlier to compare</p>
  const flat = Math.abs(value) < 0.005
  const up = value > 0
  const good = goodWhen === "neutral" || flat ? null : (goodWhen === "up") === up
  const Icon = flat ? IconMinus : up ? IconArrowUpRight : IconArrowDownRight
  return (
    <p className="mt-2 flex items-center gap-1 text-[12px] text-desk-ink-3">
      <span className={cn("inline-flex items-center gap-0.5 font-semibold", good === true && "text-emerald-700 dark:text-emerald-400", good === false && "text-red-600 dark:text-red-400", good === null && "text-desk-ink-2")}>
        <Icon className="size-3.5" stroke={2.25} />
        {flat ? "0%" : `${Math.abs(value * 100).toFixed(0)}%`}
      </span>
      vs previous {days} days
    </p>
  )
}

function Kpi({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className={cn(card, "p-4")}>
      <p className="text-[12.5px] font-medium text-desk-ink-3">{label}</p>
      <p className="mt-1.5 text-[26px] leading-none font-bold tracking-[-0.02em] text-desk-ink tabular-nums">{value}</p>
      {children}
    </div>
  )
}

function BarList({ rows }: { rows: Array<{ key: string; label: string; count: number; share: number; color?: string }> }) {
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate text-desk-ink-2">{row.label}</span>
            <span className="shrink-0 text-desk-ink tabular-nums">
              {row.count} <span className="text-desk-ink-3">· {Math.round(row.share * 100)}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-desk-subtle">
            <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.max(2, row.share * 100)}%`, backgroundColor: row.color }} />
          </div>
        </li>
      ))}
      {rows.length === 0 ? <li className="text-[13px] text-desk-ink-3">Nothing in this period.</li> : null}
    </ul>
  )
}

const volumeConfig = {
  created: { label: "New", color: "var(--color-brand-500)" },
  resolved: { label: "Resolved", color: "#10b981" },
} satisfies ChartConfig

const responseConfig = {
  firstResponse: { label: "First response", theme: { light: "#1f56e0", dark: "#60a5fa" } },
} satisfies ChartConfig

const hourLabel = (hour: number) => (hour === 0 ? "12 AM" : hour === 12 ? "12 PM" : hour > 12 ? `${hour - 12} PM` : `${hour} AM`)
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export function AnalyticsPage() {
  const period = usePeriod()
  const desk = useDesk()
  const overview = useQuery({
    queryKey: ["analytics", period.params],
    queryFn: () => api.get<Overview>(`/api/app/analytics${query(period.params)}`),
    staleTime: 60_000,
  })
  const data = overview.data
  const chart = useMemo(() => {
    if (!data) return []
    return data.days.map((day) => {
      const date = new Date(`${day.day}T12:00:00Z`)
      return {
        ...day,
        label: new Intl.DateTimeFormat(undefined, data.days.length > 14 ? { month: "short", day: "numeric", timeZone: "UTC" } : { weekday: "short", timeZone: "UTC" }).format(date),
        fullLabel: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(date),
        firstResponse: day.firstResponse === null ? null : Math.round((day.firstResponse / 60) * 10) / 10,
      }
    })
  }, [data])
  const heat = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
    for (const cell of data?.heatmap ?? []) grid[cell.dow - 1][cell.hour] = cell.count
    return { grid, max: Math.max(1, ...grid.flat()) }
  }, [data])
  // Only the hours anyone actually wrote in (with a little margin), so the grid stays readable.
  const hours = useMemo(() => {
    const used = (data?.heatmap ?? []).map((cell) => cell.hour)
    const first = used.length ? Math.max(0, Math.min(...used) - 1) : 7
    const last = used.length ? Math.min(23, Math.max(...used) + 1) : 20
    return Array.from({ length: last - first + 1 }, (_, index) => first + index)
  }, [data])
  const totalChannels = (data?.channels ?? []).reduce((sum, row) => sum + row.count, 0)

  return (
    <PageFrame
      title="Analytics"
      description={data ? `How your team handled conversations, ${rangeLabel(data.range)}.` : "How your team is handling conversations."}
      actions={<PeriodControls {...period} />}
    >
      {!data ? (
        <Loading error={overview.error} retry={() => void overview.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="New conversations" value={String(data.kpis.current.created)}>
              <Delta value={change(data.kpis.current.created, data.kpis.previous.created)} goodWhen="neutral" days={period.days} />
            </Kpi>
            <Kpi label="First response (median)" value={duration(data.kpis.current.firstResponse)}>
              <Delta value={change(data.kpis.current.firstResponse, data.kpis.previous.firstResponse)} goodWhen="down" days={period.days} />
            </Kpi>
            <Kpi label="Time to resolve (median)" value={duration(data.kpis.current.resolution)}>
              <Delta value={change(data.kpis.current.resolution, data.kpis.previous.resolution)} goodWhen="down" days={period.days} />
            </Kpi>
            <Kpi label="Satisfaction" value={data.kpis.current.csat === null ? "—" : `${data.kpis.current.csat}%`}>
              {data.kpis.current.csatResponses ? (
                <Delta value={change(data.kpis.current.csat, data.kpis.previous.csat)} goodWhen="up" days={period.days} />
              ) : (
                <p className="mt-2 text-[12px] text-desk-ink-3">No ratings yet</p>
              )}
            </Kpi>
            <Kpi label="Open right now" value={String(data.now.open)}>
              <p className="mt-2 text-[12px] text-desk-ink-3">
                {data.now.waiting} waiting on a reply ·{" "}
                <Link href="/inbox" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                  Go to inbox
                </Link>
              </p>
            </Kpi>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Panel title="Conversation volume" description="New conversations and conversations resolved each day" className="xl:col-span-2">
              <ChartContainer config={volumeConfig} className="aspect-auto h-[260px] w-full">
                <BarChart data={chart} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
                  <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={44} />
                  <ChartTooltip cursor={{ fillOpacity: 0.6 }} content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ""} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="created" fill="var(--color-created)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="resolved" fill="var(--color-resolved)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ChartContainer>
            </Panel>
            <Panel title="Channels" description="Where new conversations came from">
              <BarList rows={data.channels.map((row) => ({ key: row.channel, label: CHANNEL_NAMES[row.channel], count: row.count, share: totalChannels ? row.count / totalChannels : 0 }))} />
            </Panel>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Panel title="First response time" description={`Median minutes until a customer got their first reply${period.businessHours ? ", business hours only" : ""}`}>
              <ChartContainer config={responseConfig} className="aspect-auto h-[230px] w-full">
                <AreaChart data={chart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="first-response-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-firstResponse)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--color-firstResponse)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
                  <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} tickFormatter={(value) => `${value}m`} />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        indicator="line"
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ""}
                        formatter={(value) => (
                          <span className="flex w-full justify-between gap-4">
                            <span className="text-muted-foreground">First response</span>
                            <span className="font-mono font-medium tabular-nums">{value} min</span>
                          </span>
                        )}
                      />
                    }
                  />
                  <Area dataKey="firstResponse" type="monotone" stroke="var(--color-firstResponse)" strokeWidth={2} fill="url(#first-response-fill)" connectNulls dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ChartContainer>
            </Panel>

            <Panel title="Busiest hours" description={`New conversations by day and hour (${data.range.timezone.replaceAll("_", " ")} time)`}>
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[460px] table-fixed border-separate border-spacing-1 text-[11px]">
                  <caption className="sr-only">New conversations by weekday and hour</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="w-9" />
                      {hours.map((hour) => (
                        <th key={hour} scope="col" className="overflow-visible text-left font-normal whitespace-nowrap text-desk-ink-3">
                          {hour % 3 === 0 ? <span aria-hidden="true">{hourLabel(hour).replace(" ", "")}</span> : null}
                          <span className="sr-only">{hourLabel(hour)}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {WEEKDAYS.map((day, row) => (
                      <tr key={day}>
                        <th scope="row" className="pr-1 text-left font-medium text-desk-ink-3">
                          {day}
                        </th>
                        {hours.map((hour) => {
                          const value = heat.grid[row][hour]
                          const strength = value / heat.max
                          return (
                            <td
                              key={hour}
                              title={`${day} ${hourLabel(hour)}: ${value} new`}
                              className="h-7 rounded-[5px] bg-desk-subtle"
                              style={value ? { backgroundColor: `rgb(242 164 40 / ${(0.16 + strength * 0.84).toFixed(2)})` } : undefined}
                            >
                              <span className="sr-only">{value}</span>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-desk-ink-3">
                Fewer
                <span className="h-2.5 w-24 rounded-full bg-[linear-gradient(90deg,rgb(242_164_40/0.16),rgb(242_164_40/1))]" />
                More
              </div>
            </Panel>
          </div>
          <p className="mt-4 text-[12px] text-desk-ink-3">
            {data.now.unassigned} open {data.now.unassigned === 1 ? "conversation is" : "conversations are"} unassigned.{" "}
            <Link href={`/reports${query(period.params)}`} className="inline-flex items-center gap-1 font-medium text-[#1264d6] hover:underline dark:text-blue-400">
              See how each person is doing <IconArrowRight className="size-3.5" />
            </Link>
            {desk.isAdmin ? null : " Showing the inboxes you're in."}
          </p>
        </>
      )}
    </PageFrame>
  )
}

type SortKey = "name" | "handled" | "resolved" | "rate" | "firstReply" | "resolution" | "csat" | "openNow"

export function ReportsPage() {
  const period = usePeriod()
  const report = useQuery({
    queryKey: ["reports", period.params],
    queryFn: () => api.get<Report>(`/api/app/reports${query(period.params)}`),
    staleTime: 60_000,
  })
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "handled", desc: true })
  const data = report.data
  const agents = useMemo(() => {
    if (!data) return []
    const value = (agent: Report["agents"][number]): number | string => {
      if (sort.key === "name") return agent.name.toLowerCase()
      if (sort.key === "rate") return agent.handled ? agent.resolved / agent.handled : -1
      const raw = agent[sort.key]
      return raw === null ? (sort.desc ? -1 : Number.MAX_SAFE_INTEGER) : raw
    }
    return [...data.agents].sort((a, b) => {
      const left = value(a)
      const right = value(b)
      const result = left < right ? -1 : left > right ? 1 : 0
      return sort.desc ? -result : result
    })
  }, [data, sort])

  const header = (key: SortKey, label: string, align: "left" | "right" = "right") => (
    <th scope="col" className={cn("px-3 py-3 font-semibold whitespace-nowrap", align === "right" ? "text-right" : "pl-5 text-left")}>
      <button
        type="button"
        onClick={() => setSort((current) => ({ key, desc: current.key === key ? !current.desc : key !== "name" }))}
        className={cn("inline-flex items-center gap-1 uppercase hover:text-desk-ink", sort.key === key && "text-desk-ink")}
      >
        {label}
        {sort.key === key ? sort.desc ? <IconChevronDown className="size-3.5" /> : <IconChevronUp className="size-3.5" /> : null}
      </button>
    </th>
  )
  const totalChannel = (data?.channels ?? []).reduce((sum, row) => sum + row.created, 0)
  const totalLabels = data?.team.created ?? 0

  return (
    <PageFrame
      title="Reports"
      description={data ? `${data.team.created} conversations started ${rangeLabel(data.range)}.` : "How each person and channel is doing."}
      tabs={<ReportTabs days={period.days} />}
      actions={
        <>
          <PeriodControls {...period} />
          <a
            href={`/api/app/reports/export${query(period.params)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3.5 text-[13px] font-medium hover:bg-desk-subtle"
          >
            <IconDownload className="size-4" />
            Export CSV
          </a>
        </>
      }
    >
      {!data ? (
        <Loading error={report.error} retry={() => void report.refetch()} />
      ) : (
        <>
          <section className={cn(card, "overflow-hidden")}>
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <h2 className="text-[16px] font-bold text-desk-ink">Agent performance</h2>
              <span className="text-[12px] text-desk-ink-3">Times are medians · click a column to sort</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead className="border-y border-desk-line bg-desk-subtle/60 text-[11.5px] tracking-[0.03em] text-desk-ink-3">
                  <tr>
                    {header("name", "Agent", "left")}
                    {header("handled", "Handled")}
                    {header("resolved", "Resolved")}
                    {header("rate", "Resolution rate")}
                    {header("firstReply", "First reply")}
                    {header("resolution", "Time to resolve")}
                    {header("csat", "Satisfaction")}
                    {header("openNow", "Open now")}
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-line">
                  {agents.map((agent) => (
                    <tr key={agent.id}>
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-3">
                          <AgentAvatar agent={agent} size={30} />
                          <span>
                            <span className="block font-semibold text-desk-ink">{agent.name}</span>
                            {agent.jobTitle ? <span className="block text-[11.5px] text-desk-ink-3">{agent.jobTitle}</span> : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{agent.handled}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{agent.resolved}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{agent.handled ? `${Math.round((agent.resolved / agent.handled) * 100)}%` : "—"}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{duration(agent.firstReply)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{duration(agent.resolution)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{agent.csat === null ? "—" : `${agent.csat}%`}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{agent.openNow}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-desk-line font-bold text-desk-ink">
                  <tr>
                    <td className="px-5 py-3">Whole team</td>
                    <td className="px-3 py-3 text-right tabular-nums">{data.team.handled}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{data.team.resolved}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{data.team.handled ? `${Math.round((data.team.resolved / data.team.handled) * 100)}%` : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{duration(data.team.firstReply)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{duration(data.team.resolution)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{data.team.csat === null ? "—" : `${data.team.csat}%`}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{data.team.openNow}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="border-t border-desk-line px-5 py-3 text-[12px] text-desk-ink-3">
              Handled: conversations the person replied to in this period. Resolved: conversations resolved while assigned to them. Satisfaction: share of 4 and 5 ratings.
            </p>
          </section>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <section className={cn(card, "overflow-hidden")}>
              <h2 className="px-5 py-4 text-[16px] font-bold text-desk-ink">By channel</h2>
              <table className="w-full text-[13px]">
                <thead className="border-y border-desk-line bg-desk-subtle/60 text-[11.5px] tracking-[0.03em] text-desk-ink-3 uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">Channel</th>
                    <th className="px-3 py-3 text-right font-semibold">Conversations</th>
                    <th className="px-3 py-3 text-right font-semibold">Resolved</th>
                    <th className="px-3 py-3 text-right font-semibold">First reply</th>
                    <th className="px-5 py-3 text-right font-semibold">Satisfaction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-line">
                  {data.channels.map((row) => (
                    <tr key={row.channel}>
                      <td className="px-5 py-3 font-medium text-desk-ink">{CHANNEL_NAMES[row.channel]}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.created} <span className="text-desk-ink-3">({totalChannel ? Math.round((row.created / totalChannel) * 100) : 0}%)</span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{row.resolved}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{duration(row.firstReply)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{row.csat === null ? "—" : `${row.csat}%`}</td>
                    </tr>
                  ))}
                  {data.channels.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-desk-ink-3">
                        No conversations in this period.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </section>
            <section className={cn(card, "overflow-hidden")}>
              <h2 className="px-5 py-4 text-[16px] font-bold text-desk-ink">By topic</h2>
              <div className="border-t border-desk-line px-5 py-4">
                <BarList rows={data.labels.map((label) => ({ key: label.id, label: label.name, count: label.count, share: totalLabels ? label.count / totalLabels : 0, color: label.color }))} />
                {data.labels.length === 0 ? <p className="mt-1 text-[12px] text-desk-ink-3">Label conversations to see what customers ask about most.</p> : null}
              </div>
            </section>
          </div>
        </>
      )}
    </PageFrame>
  )
}

/* ───────────── Customer satisfaction ───────────── */

const RATING_COLORS: Record<number, string> = { 1: "#e5484d", 2: "#f76b15", 3: "#f5b100", 4: "#65ba74", 5: "#2f9e5b" }

const satisfactionConfig = {
  positive: { label: "Good or amazing", color: "#2f9e5b" },
  neutral: { label: "Okay", color: "#f5b100" },
  negative: { label: "Bad or terrible", color: "#e5484d" },
} satisfies ChartConfig

function PointsDelta({ current, previous, days }: { current: number | null; previous: number | null; days: number }) {
  if (current === null || previous === null) return <p className="mt-2 text-[12px] text-desk-ink-3">Nothing earlier to compare</p>
  const diff = Math.round((current - previous) * 10) / 10
  const Icon = diff === 0 ? IconMinus : diff > 0 ? IconArrowUpRight : IconArrowDownRight
  return (
    <p className="mt-2 flex items-center gap-1 text-[12px] text-desk-ink-3">
      <span className={cn("inline-flex items-center gap-0.5 font-semibold", diff > 0 && "text-emerald-700 dark:text-emerald-400", diff < 0 && "text-red-600 dark:text-red-400", diff === 0 && "text-desk-ink-2")}>
        <Icon className="size-3.5" stroke={2.25} />
        {Math.abs(diff)} pts
      </span>
      vs previous {days} days
    </p>
  )
}

function FilterSelect({ label, allLabel, value, options, onChange }: { label: string; allLabel: string; value: string | null; options: Array<{ value: string; label: string; icon?: React.ReactNode }>; onChange: (value: string | null) => void }) {
  const current = options.find((option) => option.value === value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex h-9 max-w-64 items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3 text-[13px] font-medium text-desk-ink outline-none hover:bg-desk-subtle focus-visible:ring-2 focus-visible:ring-brand-400/50",
          current && "border-brand-400/70 bg-brand-50 dark:bg-brand-400/10"
        )}
      >
        <span className="text-desk-ink-3">{label}:</span>
        <span className="truncate">{current?.label ?? allLabel}</span>
        <IconChevronDown className="size-3.5 shrink-0 text-desk-ink-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-60 overflow-y-auto">
        <DropdownMenuRadioGroup value={value ?? "all"} onValueChange={(next) => onChange(next === "all" ? null : String(next))}>
          <DropdownMenuRadioItem value="all" closeOnClick>
            {allLabel}
          </DropdownMenuRadioItem>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
              {option.icon}
              <span className="truncate">{option.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ratingOf = (value: number) => RATINGS.find((item) => item.value === value) ?? RATINGS[2]

export function SatisfactionPage() {
  const period = usePeriod()
  const desk = useDesk()
  const { search, set } = period
  const filters = {
    inbox: search.get("inbox"),
    team: search.get("team"),
    agent: search.get("agent"),
  }
  const requestedRating = Number(search.get("rating"))
  const rating = Number.isInteger(requestedRating) && requestedRating >= 1 && requestedRating <= 5 ? requestedRating : null
  const withComments = search.get("comments") === "1"
  const page = Math.max(1, Number(search.get("page")) || 1)
  const scopeParams = { days: period.days, inbox: filters.inbox, team: filters.team, agent: filters.agent }
  const listParams = { ...scopeParams, rating, comments: withComments ? 1 : undefined }
  const report = useQuery({
    queryKey: ["csat-report", { ...listParams, page }],
    queryFn: () => api.get<CsatData>(`/api/app/reports/csat${query({ ...listParams, page: page === 1 ? undefined : page })}`),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })
  const data = report.data
  const current = data?.summary.current
  const previous = data?.summary.previous
  const chart = useMemo(
    () =>
      (data?.days ?? []).map((day) => {
        const date = new Date(`${day.day}T12:00:00Z`)
        return {
          ...day,
          label: new Intl.DateTimeFormat(undefined, data!.days.length > 14 ? { month: "short", day: "numeric", timeZone: "UTC" } : { weekday: "short", timeZone: "UTC" }).format(date),
          fullLabel: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" }).format(date),
        }
      }),
    [data]
  )
  const filtered = Boolean(filters.inbox || filters.team || filters.agent)
  const surveysOff = !desk.workspace.settings.csat.enabled
  // Highest rating wins a tie.
  const mostCommon = current?.distribution.reduce<{ rating: number; count: number } | null>((best, row) => (row.count && (!best || row.count >= best.count) ? row : best), null)
  const when = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
  const fullWhen = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" })
  const first = data ? (data.responses.page - 1) * data.responses.pageSize : 0
  const last = data ? first + data.responses.items.length : 0

  return (
    <PageFrame
      title="Reports"
      description={data ? `What customers said after their conversations, ${rangeLabel(data.range)}.` : "What customers said after their conversations."}
      tabs={<ReportTabs days={period.days} />}
      actions={
        <>
          <PeriodControls {...period} showBusinessHours={false} />
          <a
            href={`/api/app/reports/csat/export${query(listParams)}`}
            download
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3.5 text-[13px] font-medium hover:bg-desk-subtle"
          >
            <IconDownload className="size-4" />
            Export CSV
          </a>
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {desk.inboxes.length > 1 || filters.inbox ? (
          <FilterSelect
            label="Inbox"
            allLabel="All inboxes"
            value={filters.inbox}
            options={desk.inboxes.map((inbox) => ({ value: inbox.id, label: inbox.name, icon: <ChannelIcon channel={inbox.channel} className="size-4" /> }))}
            onChange={(value) => set({ inbox: value, page: null })}
          />
        ) : null}
        {desk.teams.length ? (
          <FilterSelect label="Team" allLabel="All teams" value={filters.team} options={desk.teams.map((team) => ({ value: team.id, label: team.name }))} onChange={(value) => set({ team: value, page: null })} />
        ) : null}
        <FilterSelect
          label="Agent"
          allLabel="Everyone"
          value={filters.agent}
          options={desk.agents.map((agent) => ({ value: agent.id, label: agent.id === desk.me.id ? `${agent.name} (you)` : agent.name, icon: <AgentAvatar agent={agent} size={18} /> }))}
          onChange={(value) => set({ agent: value, page: null })}
        />
        {filtered ? (
          <button type="button" onClick={() => set({ inbox: null, team: null, agent: null, page: null })} className="px-1.5 text-[12.5px] font-medium text-[#1264d6] hover:underline dark:text-blue-400">
            Clear filters
          </button>
        ) : null}
        {report.isFetching && data ? <IconLoader2 className="size-4 animate-spin text-desk-ink-3" aria-label="Updating" /> : null}
      </div>

      {surveysOff ? (
        <p className="mb-4 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          Satisfaction surveys are turned off, so customers aren&apos;t being asked to rate their conversations.{" "}
          {desk.isAdmin ? (
            <Link href="/settings/workspace" className="font-semibold underline underline-offset-2">
              Turn them on in workspace settings
            </Link>
          ) : (
            "An admin can turn them on in workspace settings."
          )}
        </p>
      ) : null}

      {!data || !current || !previous ? (
        <Loading error={report.error} retry={() => void report.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Responses" value={String(current.responses)}>
              <Delta value={change(current.responses, previous.responses)} goodWhen="up" days={period.days} />
            </Kpi>
            <Kpi label="Satisfaction score" value={current.satisfaction === null ? "—" : `${current.satisfaction}%`}>
              {current.responses ? (
                <PointsDelta current={current.satisfaction} previous={previous.satisfaction} days={period.days} />
              ) : (
                <p className="mt-2 text-[12px] text-desk-ink-3">No ratings in this period</p>
              )}
            </Kpi>
            <Kpi label="Response rate" value={current.responseRate === null ? "—" : `${current.responseRate}%`}>
              <p className="mt-2 text-[12px] text-desk-ink-3">
                {current.sent ? `${current.answered} of ${current.sent} ${current.sent === 1 ? "survey" : "surveys"} answered` : "No surveys sent in this period"}
              </p>
            </Kpi>
            <Kpi label="Average rating" value={current.average === null ? "—" : `${current.average.toFixed(1)}`}>
              <p className="mt-2 text-[12px] text-desk-ink-3">{mostCommon ? `Out of 5 · most often “${ratingOf(mostCommon.rating).label}”` : "Out of 5"}</p>
            </Kpi>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-3">
            <Panel title="Ratings" description="Click a rating to see those responses">
              {current.responses ? (
                <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-desk-subtle" aria-hidden="true">
                  {[...current.distribution].reverse().map((row) =>
                    row.count ? <span key={row.rating} style={{ width: `${(row.count / current.responses) * 100}%`, backgroundColor: RATING_COLORS[row.rating] }} /> : null
                  )}
                </div>
              ) : null}
              <ul className="space-y-1">
                {[...current.distribution].reverse().map((row) => {
                  const meta = ratingOf(row.rating)
                  const share = current.responses ? row.count / current.responses : 0
                  const selected = rating === row.rating
                  return (
                    <li key={row.rating}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => set({ rating: selected ? null : String(row.rating), page: null })}
                        className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-desk-subtle", selected && "bg-desk-subtle ring-1 ring-desk-line")}
                      >
                        <span className="text-[18px] leading-none" aria-hidden="true">
                          {meta.emoji}
                        </span>
                        <span className="w-[72px] shrink-0 text-desk-ink-2">{meta.label}</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-desk-subtle">
                          <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, backgroundColor: RATING_COLORS[row.rating] }} />
                        </span>
                        <span className="w-[74px] shrink-0 text-right text-desk-ink tabular-nums">
                          {row.count} <span className="text-desk-ink-3">· {Math.round(share * 100)}%</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Panel>
            <Panel title="Satisfaction over time" description="Ratings received each day" className="xl:col-span-2">
              <ChartContainer config={satisfactionConfig} className="aspect-auto h-[240px] w-full">
                <BarChart data={chart} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
                  <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={44} />
                  <ChartTooltip cursor={{ fillOpacity: 0.6 }} content={<ChartTooltipContent labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ""} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="positive" stackId="ratings" fill="var(--color-positive)" maxBarSize={26} />
                  <Bar dataKey="neutral" stackId="ratings" fill="var(--color-neutral)" maxBarSize={26} />
                  <Bar dataKey="negative" stackId="ratings" fill="var(--color-negative)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ChartContainer>
            </Panel>
          </div>

          <section className={cn(card, "mt-4 overflow-hidden")} aria-label="Responses">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-bold text-desk-ink">Responses</h2>
                {rating ? (
                  <button
                    type="button"
                    onClick={() => set({ rating: null, page: null })}
                    className="inline-flex items-center gap-1 rounded-full bg-desk-subtle px-2.5 py-0.5 text-[12px] font-medium text-desk-ink-2 hover:text-desk-ink"
                    title="Show every rating"
                  >
                    {ratingOf(rating).emoji} {ratingOf(rating).label} <span aria-hidden="true">×</span>
                  </button>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-desk-ink-2">
                <Switch
                  checked={withComments}
                  onCheckedChange={(checked) => set({ comments: checked ? "1" : null, page: null })}
                  className="data-checked:bg-brand-500 data-unchecked:bg-[#dfe2ec] dark:data-unchecked:bg-desk-line"
                />
                Only with comments
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-[13px]">
                <thead className="border-y border-desk-line bg-desk-subtle/60 text-[11.5px] tracking-[0.03em] text-desk-ink-3 uppercase">
                  <tr>
                    <th scope="col" className="py-3 pr-3 pl-5 text-left font-semibold">
                      Customer
                    </th>
                    <th scope="col" className="px-3 py-3 text-left font-semibold">
                      Rating
                    </th>
                    <th scope="col" className="w-[34%] px-3 py-3 text-left font-semibold">
                      Comment
                    </th>
                    <th scope="col" className="px-3 py-3 text-left font-semibold">
                      Agent
                    </th>
                    <th scope="col" className="px-3 py-3 text-left font-semibold">
                      Conversation
                    </th>
                    <th scope="col" className="py-3 pr-5 pl-3 text-right font-semibold">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-line">
                  {data.responses.items.map((row) => {
                    const meta = ratingOf(row.rating)
                    return (
                      <tr key={row.id} className="align-top">
                        <td className="py-3 pr-3 pl-5">
                          {row.contact ? (
                            <span className="flex items-center gap-2.5">
                              <ContactAvatar contact={row.contact} size={28} />
                              <span className="min-w-0">
                                <span className="block max-w-[180px] truncate font-semibold text-desk-ink">{row.contact.name}</span>
                                {row.contact.email && row.contact.email !== row.contact.name ? <span className="block max-w-[180px] truncate text-[11.5px] text-desk-ink-3">{row.contact.email}</span> : null}
                              </span>
                            </span>
                          ) : (
                            <span className="text-desk-ink-3">Deleted contact</span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ backgroundColor: `${RATING_COLORS[row.rating]}1f`, color: RATING_COLORS[row.rating] }}>
                            <span className="text-[14px]" aria-hidden="true">
                              {meta.emoji}
                            </span>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-desk-ink-2">{row.comment ? <p className="line-clamp-3 break-words whitespace-pre-line" title={row.comment}>{row.comment}</p> : <span className="text-desk-ink-3">No comment</span>}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {row.agent ? (
                            <span className="flex items-center gap-2">
                              <AgentAvatar agent={row.agent} size={22} />
                              <span className="text-desk-ink-2">{row.agent.name}</span>
                            </span>
                          ) : (
                            <span className="text-desk-ink-3">Unassigned</span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <Link href={`/inbox?c=${row.conversationNumber}`} className="font-semibold text-[#1264d6] hover:underline dark:text-blue-400">
                            #{row.conversationNumber}
                          </Link>
                          {row.inbox ? (
                            <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-desk-ink-3">
                              <ChannelIcon channel={row.inbox.channel} className="size-3.5" />
                              {row.inbox.name}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap text-desk-ink-2 tabular-nums" title={fullWhen.format(new Date(row.createdAt))}>
                          {when.format(new Date(row.createdAt))}
                        </td>
                      </tr>
                    )
                  })}
                  {data.responses.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-desk-ink-3">
                        {rating || withComments ? "No responses match these filters." : surveysOff ? "No ratings in this period." : "No ratings in this period yet. Customers are asked to rate a conversation after it's resolved."}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            {data.responses.total > 0 ? (
              <div className="flex items-center justify-between gap-3 border-t border-desk-line px-5 py-3 text-[12.5px] text-desk-ink-3">
                <span className="tabular-nums">
                  {first + 1}–{last} of {data.responses.total}
                </span>
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => set({ page: page - 1 <= 1 ? null : String(page - 1) })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-desk-line bg-desk-surface px-2.5 font-medium text-desk-ink hover:bg-desk-subtle disabled:pointer-events-none disabled:opacity-45"
                  >
                    <IconChevronLeft className="size-4" />
                    Newer
                  </button>
                  <button
                    type="button"
                    disabled={last >= data.responses.total}
                    onClick={() => set({ page: String(page + 1) })}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-desk-line bg-desk-surface px-2.5 font-medium text-desk-ink hover:bg-desk-subtle disabled:pointer-events-none disabled:opacity-45"
                  >
                    Older
                    <IconChevronRight className="size-4" />
                  </button>
                </span>
              </div>
            ) : null}
          </section>
          <p className="mt-4 text-[12px] text-desk-ink-3">
            Satisfaction score is the share of ratings that were Good or Amazing (4 or 5). Ratings count toward whoever was assigned when the customer answered.
            {desk.isAdmin ? null : " Showing the inboxes you're in."}
          </p>
        </>
      )}
    </PageFrame>
  )
}
