import type { DaySchedule } from "./types"

/** Business-hours maths in a workspace's own time zone (handles daylight saving). */

export interface Schedule {
  enabled: boolean
  days: DaySchedule[]
}

const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(timeZone: string) {
  let value = formatters.get(timeZone)
  if (!value) {
    value = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      weekday: "short",
    })
    formatters.set(timeZone, value)
  }
  return value
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

export function zonedParts(date: Date, timeZone: string) {
  const parts = formatter(timeZone).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "0"
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  }
}

function offsetMs(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000
}

/** The instant when the wall clock in `timeZone` reads the given local time. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  let result = guess - offsetMs(new Date(guess), timeZone)
  const corrected = guess - offsetMs(new Date(result), timeZone)
  if (corrected !== result) result = corrected
  return new Date(result)
}

const minutesOf = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number)
  return (hours || 0) * 60 + (minutes || 0)
}

/** Open windows (UTC instants) for the local calendar day containing `date`. */
function windowFor(date: Date, schedule: Schedule, timeZone: string) {
  const local = zonedParts(date, timeZone)
  const day = schedule.days.find((entry) => entry.day === local.weekday)
  if (!day?.open) return { local, window: null }
  const start = minutesOf(day.start)
  const end = minutesOf(day.end)
  if (end <= start) return { local, window: null }
  return {
    local,
    window: {
      start: zonedToUtc(local.year, local.month, local.day, Math.floor(start / 60), start % 60, timeZone),
      end: zonedToUtc(local.year, local.month, local.day, Math.floor(end / 60), end % 60, timeZone),
    },
  }
}

/** Start of the next local calendar day after `local`, as a UTC instant (noon, safely inside the day). */
function nextDay(local: { year: number; month: number; day: number }, timeZone: string) {
  const next = new Date(Date.UTC(local.year, local.month - 1, local.day + 1))
  return zonedToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 12, 0, timeZone)
}

const hasOpenDay = (schedule: Schedule) =>
  schedule.days.some((day) => day.open && minutesOf(day.end) > minutesOf(day.start))

export function isOpenAt(date: Date, schedule: Schedule, timeZone: string) {
  if (!schedule.enabled) return true
  const { window } = windowFor(date, schedule, timeZone)
  return Boolean(window && date >= window.start && date < window.end)
}

/** Seconds between two instants, counting only business hours when the schedule is on. */
export function businessSecondsBetween(start: Date, end: Date, schedule: Schedule, timeZone: string) {
  const total = Math.max(0, Math.round((end.getTime() - start.getTime()) / 1000))
  if (!schedule.enabled || total === 0) return total
  if (!hasOpenDay(schedule)) return 0

  let seconds = 0
  let cursor = start
  for (let guard = 0; guard < 800 && cursor < end; guard++) {
    const { local, window } = windowFor(cursor, schedule, timeZone)
    if (window) {
      const from = Math.max(window.start.getTime(), start.getTime())
      const to = Math.min(window.end.getTime(), end.getTime())
      if (to > from) seconds += (to - from) / 1000
    }
    cursor = nextDay(local, timeZone)
  }
  return Math.round(seconds)
}

/** The instant that is `minutes` of business time after `start`. */
export function addBusinessMinutes(start: Date, minutes: number, schedule: Schedule, timeZone: string) {
  if (!schedule.enabled || !hasOpenDay(schedule)) return new Date(start.getTime() + minutes * 60_000)
  let remaining = minutes * 60_000
  let cursor = start
  for (let guard = 0; guard < 800; guard++) {
    const { local, window } = windowFor(cursor, schedule, timeZone)
    if (window && cursor < window.end) {
      const from = Math.max(cursor.getTime(), window.start.getTime())
      const available = window.end.getTime() - from
      if (remaining <= available) return new Date(from + remaining)
      remaining -= available
    }
    cursor = nextDay(local, timeZone)
    const next = windowFor(cursor, schedule, timeZone)
    if (next.window) cursor = new Date(Math.min(cursor.getTime(), next.window.start.getTime()))
  }
  return new Date(start.getTime() + minutes * 60_000)
}

/** When the team is next open, or null if it's open now (or hours are off). */
export function nextOpening(date: Date, schedule: Schedule, timeZone: string): Date | null {
  if (!schedule.enabled || isOpenAt(date, schedule, timeZone) || !hasOpenDay(schedule)) return null
  let cursor = date
  for (let guard = 0; guard < 14; guard++) {
    const { local, window } = windowFor(cursor, schedule, timeZone)
    if (window && date < window.start) return window.start
    cursor = nextDay(local, timeZone)
  }
  return null
}
