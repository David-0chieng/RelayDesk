"use client"

import { useState, useSyncExternalStore } from "react"
import {
  IconBrandInstagram,
  IconBrandMessenger,
  IconBrandWhatsapp,
  IconClockHour4,
  IconFlag3Filled,
  IconFlame,
  IconMail,
  IconMessageCircle,
  IconShieldCheck,
  IconShieldQuestion,
} from "@tabler/icons-react"

import type { AgentDTO, LabelDTO } from "@/lib/shared/dto"
import type { Availability, Channel, ConversationStatus, Priority } from "@/lib/shared/types"
import { avatarColor, CHANNEL_NAMES, initials, PRIORITY_NAMES, slaState, STATUS_NAMES } from "@/lib/client/format"
import { cn } from "@/lib/utils"

/* ───────────── Time that moves (countdowns, "2m ago") ───────────── */

let now = Date.now()
const nowListeners = new Set<() => void>()
let nowTimer: ReturnType<typeof setInterval> | null = null
function subscribeNow(listener: () => void) {
  nowListeners.add(listener)
  nowTimer ??= setInterval(() => {
    now = Date.now()
    nowListeners.forEach((fn) => fn())
  }, 30_000)
  return () => {
    nowListeners.delete(listener)
    if (!nowListeners.size && nowTimer) {
      clearInterval(nowTimer)
      nowTimer = null
    }
  }
}
/** The current time, refreshed every 30 seconds for everything that shows relative times. */
export function useNow() {
  return useSyncExternalStore(subscribeNow, () => now, () => 0)
}

/* ───────────── Avatars ───────────── */

export function ContactAvatar({
  contact,
  size = 36,
  soft = false,
  channel,
  className,
}: {
  contact: { id: string; name: string; avatarUrl: string | null }
  size?: number
  /** Pale variant used next to chat bubbles. */
  soft?: boolean
  /** Shows the channel as a small badge on the avatar. */
  channel?: Channel
  className?: string
}) {
  const [broken, setBroken] = useState(false)
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      {contact.avatarUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote profile pictures from Meta or our own signed URLs
        <img
          src={contact.avatarUrl}
          alt=""
          className="size-full rounded-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-full items-center justify-center rounded-full font-semibold select-none",
            soft ? "bg-[#dde1f2] text-[#1c2848] dark:bg-[#272e47] dark:text-[#c9d1f2]" : "text-white"
          )}
          style={{ fontSize: Math.round(size * 0.37), backgroundColor: soft ? undefined : avatarColor(contact.id) }}
        >
          {initials(contact.name)}
        </span>
      )}
      {channel ? (
        <span
          className="absolute -right-0.5 -bottom-0.5 inline-flex items-center justify-center rounded-full bg-desk-surface ring-2 ring-desk-surface"
          style={{ width: Math.max(14, Math.round(size * 0.42)), height: Math.max(14, Math.round(size * 0.42)) }}
          title={CHANNEL_NAMES[channel]}
        >
          <ChannelIcon channel={channel} className="size-[78%]" colored />
        </span>
      ) : null}
    </span>
  )
}

export function AgentAvatar({
  agent,
  size = 36,
  showPresence = false,
  className,
}: {
  agent: Pick<AgentDTO, "id" | "name" | "avatarUrl"> & Partial<Pick<AgentDTO, "online" | "availability">>
  size?: number
  showPresence?: boolean
  className?: string
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      {agent.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed avatar URLs from our own API
        <img src={agent.avatarUrl} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex size-full items-center justify-center rounded-full font-semibold text-white select-none"
          style={{ fontSize: Math.round(size * 0.37), backgroundColor: avatarColor(agent.id) }}
        >
          {initials(agent.name)}
        </span>
      )}
      {showPresence && agent.availability ? (
        <PresenceDot
          availability={agent.availability}
          online={agent.online ?? false}
          className="absolute right-0 bottom-0 ring-2 ring-desk-surface"
          size={Math.max(8, Math.round(size * 0.24))}
        />
      ) : null}
    </span>
  )
}

/** Green when online and connected, amber when busy, grey when offline or away from the desk. */
export function PresenceDot({ availability, online, className, size = 8 }: { availability: Availability; online: boolean; className?: string; size?: number }) {
  const tone = availability === "offline" || !online ? "bg-desk-ink-4" : availability === "busy" ? "bg-brand-500" : "bg-[#12c46d]"
  return <span className={cn("inline-block shrink-0 rounded-full", tone, className)} style={{ width: size, height: size }} />
}

/* ───────────── Channels ───────────── */

const CHANNEL_COLORS: Record<Channel, string> = {
  widget: "text-brand-600",
  email: "text-[#3b6fd8]",
  whatsapp: "text-[#25d366]",
  messenger: "text-[#0a7cff]",
  instagram: "text-[#e1306c]",
}

export function ChannelIcon({ channel, className, colored = false }: { channel: Channel; className?: string; colored?: boolean }) {
  const Icon =
    channel === "email"
      ? IconMail
      : channel === "whatsapp"
        ? IconBrandWhatsapp
        : channel === "messenger"
          ? IconBrandMessenger
          : channel === "instagram"
            ? IconBrandInstagram
            : IconMessageCircle
  return <Icon className={cn("shrink-0", colored && CHANNEL_COLORS[channel], className)} stroke={1.8} aria-hidden="true" />
}

/* ───────────── Status, priority, labels ───────────── */

/** Filled green check used for "Resolved". */
export function SolidCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-3.5 shrink-0", className)}>
      <circle cx="8" cy="8" r="8" className="fill-emerald-500 dark:fill-emerald-400" />
      <path d="m4.9 8.2 2.1 2.1 4.1-4.4" fill="none" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const STATUS_STYLES: Record<ConversationStatus, string> = {
  open: "bg-brand-100 text-brand-700 dark:bg-brand-400/12 dark:text-brand-300",
  pending: "bg-[#e3edfd] text-[#1f56e0] dark:bg-blue-400/12 dark:text-blue-300",
  snoozed: "bg-[#efe9fb] text-[#6941c6] dark:bg-violet-400/12 dark:text-violet-300",
  resolved: "bg-[#dcf4e7] text-[#16825a] dark:bg-emerald-400/12 dark:text-emerald-300",
}

export function StatusPill({ status, className }: { status: ConversationStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold",
        status === "resolved" && "pl-1.5",
        STATUS_STYLES[status],
        className
      )}
    >
      {status === "resolved" && <SolidCheck />}
      {STATUS_NAMES[status]}
    </span>
  )
}

const PRIORITY_COLORS: Record<Priority, string> = {
  none: "text-desk-ink-4",
  low: "text-slate-400",
  medium: "text-[#e0a100]",
  high: "text-[#f57c00]",
  urgent: "text-[#e5372b]",
}

export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  if (priority === "none") return null
  return (
    <span title={`${PRIORITY_NAMES[priority]} priority`} className={cn("inline-flex shrink-0", className)}>
      <IconFlag3Filled className={cn("size-3.5", PRIORITY_COLORS[priority])} aria-label={`${PRIORITY_NAMES[priority]} priority`} />
    </span>
  )
}

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#f04438] px-1.5 text-[11px] font-bold text-white tabular-nums",
        className
      )}
      aria-label={`${count} unread`}
    >
      {count > 99 ? "99+" : count}
    </span>
  )
}

/** A label in its own colour, readable in light and dark mode. */
export function LabelChip({ label, size = "md", className }: { label: Pick<LabelDTO, "name" | "color">; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      style={{ "--label": label.color } as React.CSSProperties}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border font-semibold",
        "border-[color-mix(in_srgb,var(--label)_35%,transparent)] bg-[color-mix(in_srgb,var(--label)_12%,transparent)] text-[color-mix(in_srgb,var(--label)_72%,black)] dark:text-[color-mix(in_srgb,var(--label)_55%,white)]",
        size === "sm" ? "h-5 px-2 text-[10.5px]" : "h-7 px-3 text-[12px]",
        className
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-[var(--label)]" />
      <span className="truncate">{label.name}</span>
    </span>
  )
}

/** SLA countdown: grey with time to spare, amber under 15 minutes, red with a flame once missed. */
export function SlaChip({ dueAt, className }: { dueAt: string; className?: string }) {
  // 0 during server render and hydration, so the countdown only appears in the browser.
  const current = useNow()
  if (!current) return null
  const state = slaState(dueAt, current)
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums",
        state.tone === "breached"
          ? "bg-[#fde6e8] text-[#c42b24] dark:bg-red-400/12 dark:text-red-300"
          : state.tone === "warning"
            ? "bg-brand-100 text-brand-800 dark:bg-brand-400/12 dark:text-brand-300"
            : "bg-desk-subtle text-desk-ink-2",
        className
      )}
      title={state.tone === "breached" ? "SLA target missed" : "Time left to meet the SLA target"}
    >
      {state.tone === "breached" ? <IconFlame className="size-3" /> : <IconClockHour4 className="size-3" />}
      {state.label}
    </span>
  )
}

/** Website chats: whether the website vouched for the signed-in visitor (identity verification). */
export function IdentityBadge({ status, compact = false, className }: { status: "verified" | "unverified" | null | undefined; compact?: boolean; className?: string }) {
  if (!status) return null
  const verified = status === "verified"
  const label = verified ? "Verified" : "Not verified"
  return (
    <span
      title={verified ? "Verified: signed in on your website, which vouched for who they are" : "Not verified: not signed in on your website, so anyone could have typed these details"}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full text-[11px] font-semibold",
        compact ? "size-5 justify-center" : "h-5 px-1.5",
        verified ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200",
        className
      )}
    >
      {verified ? <IconShieldCheck className="size-3.5" stroke={2} aria-hidden /> : <IconShieldQuestion className="size-3.5" stroke={2} aria-hidden />}
      <span className={compact ? "sr-only" : undefined}>{label}</span>
    </span>
  )
}
