import type { Channel, ConversationStatus, Priority } from "@/lib/shared/types"

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  const first = parts[0].replace(/[^\p{L}\p{N}]/gu, "")[0] ?? parts[0][0]
  const last = parts.length > 1 ? (parts[parts.length - 1].replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "") : ""
  return (first + last).toUpperCase()
}

export { firstName } from "@/lib/shared/variables"

// Deep, readable colours for initials avatars; the same person always gets the same one.
const AVATAR_COLORS = ["#1c2848", "#7c6cf0", "#7a2a5c", "#0f6b5c", "#2563eb", "#e08a12", "#2b5fb4", "#3f9d4a", "#b4462f", "#5b4a8a"]

export function avatarColor(seed: string) {
  let hash = 0
  for (let index = 0; index < seed.length; index++) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
const dayMonth = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const dayMonthYear = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" })
const fullDateTime = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
const daysAgo = (date: Date, now = new Date()) => Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)

export const formatTime = (iso: string) => time.format(new Date(iso))
export const formatDateTime = (iso: string) => fullDateTime.format(new Date(iso))

/** List timestamps: "9:01 AM", "Yesterday", "Mon", "Nov 12", "Nov 12, 2025". */
export function formatListTime(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const days = daysAgo(date, now)
  if (days <= 0) return time.format(date)
  if (days === 1) return "Yesterday"
  if (days < 7) return weekday.format(date)
  return date.getFullYear() === now.getFullYear() ? dayMonth.format(date) : dayMonthYear.format(date)
}

/** Times still to come, like the end of a snooze: "9:00 AM", "tomorrow 9:00 AM", "Mon 9:00 AM", "Nov 28". */
export function formatUpcoming(iso: string) {
  const date = new Date(iso)
  const now = new Date()
  const days = -daysAgo(date, now)
  if (days <= 0) return time.format(date)
  if (days === 1) return `tomorrow ${time.format(date)}`
  if (days < 7) return `${weekday.format(date)} ${time.format(date)}`
  return date.getFullYear() === now.getFullYear() ? dayMonth.format(date) : dayMonthYear.format(date)
}

/** Day separators in a thread: "Today", "Yesterday", "Nov 20, 2026". */
export function formatDay(iso: string) {
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days === 0) return "Today"
  if (days === 1) return "Yesterday"
  return dayMonthYear.format(date)
}

export const dayKey = (iso: string) => new Date(iso).toDateString()

export function formatRelative(iso: string, now = Date.now()) {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000)
  if (seconds < 45) return "just now"
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return "yesterday"
  if (days < 7) return `${days}d ago`
  return formatListTime(iso)
}

/** "45s", "12m", "2h 5m", "3d 4h". */
export function formatDuration(totalSeconds: number) {
  const seconds = Math.max(0, Math.round(totalSeconds))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`
  const days = Math.floor(hours / 24)
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`
}

/** SLA countdown text and urgency: green > 15 min left, amber under 15, red once missed. */
export function slaState(dueIso: string, now = Date.now()) {
  const left = (new Date(dueIso).getTime() - now) / 1000
  if (left < 0) return { label: `Overdue ${formatDuration(-left)}`, tone: "breached" as const }
  return { label: `Due in ${formatDuration(left)}`, tone: left < 15 * 60 ? ("warning" as const) : ("ok" as const) }
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const CHANNEL_NAMES: Record<Channel, string> = {
  widget: "Website chat",
  email: "Email",
  whatsapp: "WhatsApp",
  messenger: "Messenger",
  instagram: "Instagram",
}

export const STATUS_NAMES: Record<ConversationStatus, string> = {
  open: "Open",
  pending: "Pending",
  snoozed: "Snoozed",
  resolved: "Resolved",
}

export const PRIORITY_NAMES: Record<Priority, string> = {
  none: "No priority",
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
}

export { fillVariables } from "@/lib/shared/variables"
