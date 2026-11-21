"use client"

import { useQueryClient } from "@tanstack/react-query"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  IconAlarm,
  IconAt,
  IconBell,
  IconBellOff,
  IconChevronDown,
  IconMenu2,
  IconMessagePlus,
  IconSearch,
  IconUserPlus,
  IconX,
} from "@tabler/icons-react"

import type { BootstrapDTO, NotificationDTO } from "@/lib/shared/dto"
import type { NotificationType } from "@/lib/shared/types"
import { api } from "@/lib/client/api"
import { keys, useDesk, useNotifications } from "@/lib/client/desk-data"
import { formatRelative } from "@/lib/client/format"
import { AVAILABILITY_OPTIONS, useSetAvailability } from "@/components/desk/availability"
import { useConnectionState } from "@/components/desk/desk-provider"
import { NewConversationDialog } from "@/components/desk/new-conversation-dialog"
import { AgentAvatar, PresenceDot, useNow } from "@/components/desk/parts"
import { SidebarContent } from "@/components/desk/sidebar"
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { Availability } from "@/lib/shared/types"
import { cn } from "@/lib/utils"

const iconButton =
  "relative inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-[#191e36] outline-none transition-colors hover:bg-desk-subtle focus-visible:ring-3 focus-visible:ring-brand-400/40 dark:text-desk-ink-2 [&_svg]:size-5"

export function TopBar() {
  return (
    <header className="flex h-[80px] shrink-0 items-center gap-3 border-b border-desk-line bg-desk-surface px-3 sm:px-5 lg:pr-5 lg:pl-[30px]">
      <MobileNav />
      <SearchBox />
      <div className="ml-auto flex shrink-0 items-center">
        <ConnectionNotice />
        <AvailabilityMenu />
        <div className="ml-2 flex items-center gap-1.5 sm:ml-6 xl:ml-8">
          <Notifications />
          <AnimatedThemeToggler className={iconButton} aria-label="Toggle dark mode" />
        </div>
        <NewConversationDialog
          trigger={
            <button
              type="button"
              className="ml-2 inline-flex h-[46px] items-center gap-2 rounded-xl bg-brand-400 px-3 text-[13px] font-semibold text-brand-950 shadow-[0_6px_14px_-6px_rgb(196_130_40/0.7)] transition-colors outline-none hover:bg-brand-300 focus-visible:ring-3 focus-visible:ring-brand-400/50 sm:ml-3.5 sm:px-[18px]"
            >
              <IconMessagePlus className="size-[18px]" stroke={2} />
              <span className="hidden sm:inline">New conversation</span>
            </button>
          }
        />
      </div>
    </header>
  )
}

function MobileNav() {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className={cn(iconButton, "lg:hidden")} aria-label="Open navigation">
        <IconMenu2 />
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="w-[250px] gap-0 border-none p-0 sm:max-w-[250px]">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SidebarContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  )
}

const noSubscription = () => () => {}

function SearchBox() {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const forCustomers = pathname.startsWith("/customers")
  const urlValue = search.get("q") ?? ""
  const [value, setValue] = useState(urlValue)
  const [syncedFrom, setSyncedFrom] = useState(urlValue)
  // Follow the URL when it changes elsewhere (back button, clearing a filter).
  if (syncedFrom !== urlValue) {
    setSyncedFrom(urlValue)
    setValue(urlValue)
  }
  const shortcut = useSyncExternalStore(noSubscription, () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl + K"), () => "Ctrl + K")

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  function apply(next: string) {
    const q = next.trim()
    if (forCustomers) {
      router.replace(q ? `/customers?q=${encodeURIComponent(q)}` : "/customers")
      return
    }
    // Search looks through every conversation, whatever its status.
    router.push(q ? `/inbox?q=${encodeURIComponent(q)}&status=all` : "/inbox")
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        apply(value)
      }}
      className="relative min-w-0 flex-1 lg:max-w-[700px]"
    >
      <IconSearch className="pointer-events-none absolute top-1/2 left-[15px] size-5 -translate-y-1/2 text-[#151b3f] dark:text-desk-ink-3" stroke={1.75} />
      <input
        ref={inputRef}
        type="search"
        aria-label={forCustomers ? "Search customers" : "Search conversations"}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setValue("")
            if (urlValue) apply("")
            event.currentTarget.blur()
          }
        }}
        className="h-[46px] w-full rounded-xl border border-[#e6e9f3] bg-desk-subtle pr-10 pl-[51px] text-[13px] text-desk-ink transition-[border-color,box-shadow,background-color] outline-none focus:border-brand-400 focus:bg-desk-surface focus:ring-3 focus:ring-brand-400/20 dark:border-desk-line [&::-webkit-search-cancel-button]:hidden"
      />
      {!value && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-10 left-[51px] flex items-center overflow-hidden text-[13px] whitespace-pre text-desk-ink-3">
          <span className="sm:hidden">Search</span>
          <span className="hidden truncate sm:inline">
            {forCustomers ? "Search customers by name, email, phone or company..." : "Search messages, customers, #numbers..."}
          </span>
          <span className="hidden shrink-0 lg:inline">{`  (${shortcut})`}</span>
        </span>
      )}
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue("")
            if (urlValue) apply("")
            inputRef.current?.focus()
          }}
          className="absolute top-1/2 right-2.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-line/60 hover:text-desk-ink"
          aria-label="Clear search"
        >
          <IconX className="size-4" />
        </button>
      )}
    </form>
  )
}

/** Only shows when the live connection has dropped, so people know updates may be late. */
function ConnectionNotice() {
  const state = useConnectionState()
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (state !== "reconnecting") {
      const frame = requestAnimationFrame(() => setVisible(false))
      return () => cancelAnimationFrame(frame)
    }
    // Brief blips (the stream renews every few minutes) aren't worth mentioning.
    const timer = setTimeout(() => setVisible(true), 4000)
    return () => clearTimeout(timer)
  }, [state])
  if (!visible) return null
  return (
    <span className="mr-3 hidden items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-[12px] font-medium text-brand-800 md:inline-flex dark:bg-brand-400/12 dark:text-brand-300">
      <span className="size-1.5 animate-pulse rounded-full bg-brand-500" />
      Reconnecting…
    </span>
  )
}

function AvailabilityMenu() {
  const { me } = useDesk()
  const setAvailability = useSetAvailability()
  const current = AVAILABILITY_OPTIONS.find((option) => option.value === me.availability) ?? AVAILABILITY_OPTIONS[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="hidden h-10 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium text-[#141c40] outline-none hover:bg-desk-subtle focus-visible:ring-3 focus-visible:ring-brand-400/40 sm:inline-flex dark:text-desk-ink"
        aria-label={`Availability: ${current.label}`}
      >
        <PresenceDot availability={me.availability} online />
        {current.label}
        <IconChevronDown className="ml-1 size-4 text-desk-ink-2" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuRadioGroup value={me.availability} onValueChange={(value) => setAvailability(value as Availability)}>
          {AVAILABILITY_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick className="items-start py-1.5">
              <PresenceDot availability={option.value} online className="mt-1.5" />
              <span>
                <span className="block font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.hint}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const NOTIFICATION_ICONS: Record<NotificationType, React.ReactNode> = {
  assigned: <IconUserPlus className="size-4 text-[#1d5fe8] dark:text-blue-400" />,
  mention: <IconAt className="size-4 text-brand-700 dark:text-brand-300" />,
  new_message: <IconBell className="size-4 text-desk-ink-2" />,
  new_conversation: <IconMessagePlus className="size-4 text-emerald-600 dark:text-emerald-400" />,
  sla_breach: <IconAlarm className="size-4 text-[#d92d20] dark:text-red-400" />,
}

function Notifications() {
  const client = useQueryClient()
  const router = useRouter()
  const desk = useDesk()
  const { data: notifications = [], isLoading } = useNotifications()
  const [open, setOpen] = useState(false)
  const current = useNow()
  const unread = desk.unreadNotifications
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default")
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPermission("Notification" in window ? Notification.permission : "unsupported"))
    return () => cancelAnimationFrame(frame)
  }, [open])

  function markRead(ids: string[] | "all") {
    const readAt = new Date().toISOString()
    client.setQueryData<NotificationDTO[]>(keys.notifications, (old) =>
      old?.map((item) => (ids === "all" || ids.includes(item.id) ? { ...item, readAt: item.readAt ?? readAt } : item))
    )
    client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) =>
      old ? { ...old, unreadNotifications: ids === "all" ? 0 : Math.max(0, old.unreadNotifications - ids.length) } : old
    )
    void api.post("/api/app/notifications", { ids }).catch(() => {})
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={iconButton} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
        <IconBell stroke={1.75} />
        {unread > 0 && (
          <span className="absolute top-[3px] right-[3px] inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#f23b2f] px-1 text-[10px] font-bold text-white ring-2 ring-desk-surface">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          <button
            type="button"
            disabled={unread === 0}
            onClick={() => markRead("all")}
            className="text-xs font-medium text-[#1264d6] hover:underline disabled:pointer-events-none disabled:text-muted-foreground dark:text-blue-400"
          >
            Mark all as read
          </button>
        </div>
        <ul className="max-h-[420px] overflow-y-auto p-1.5">
          {isLoading ? <li className="px-3 py-6 text-center text-xs text-muted-foreground">Loading…</li> : null}
          {!isLoading && notifications.length === 0 ? (
            <li className="flex flex-col items-center gap-1.5 px-6 py-8 text-center">
              <IconBellOff className="size-5 text-desk-ink-4" />
              <p className="text-[13px] font-medium">You&apos;re all caught up</p>
              <p className="text-xs text-muted-foreground">Assignments, mentions and missed targets show up here.</p>
            </li>
          ) : null}
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => {
                  if (!notification.readAt) markRead([notification.id])
                  setOpen(false)
                  if (notification.conversationNumber) router.push(`/inbox?c=${notification.conversationNumber}`)
                }}
                className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"
              >
                {notification.actor ? (
                  <AgentAvatar agent={notification.actor} size={32} />
                ) : (
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-desk-subtle">{NOTIFICATION_ICONS[notification.type]}</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[13px] leading-snug", !notification.readAt && "font-semibold")}>{notification.title}</span>
                  {notification.body ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{notification.body}</span> : null}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[11px] text-muted-foreground">{current ? formatRelative(notification.createdAt, current) : ""}</span>
                  {!notification.readAt ? <span className="size-2 rounded-full bg-[#0b5cf2] dark:bg-blue-400" aria-label="Unread" /> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {permission === "default" && desk.me.notificationPrefs.desktop ? (
          <div className="border-t px-3.5 py-2.5 text-xs text-muted-foreground">
            <button
              type="button"
              className="font-medium text-[#1264d6] hover:underline dark:text-blue-400"
              onClick={() => void Notification.requestPermission().then(setPermission)}
            >
              Turn on desktop alerts
            </button>{" "}
            so you hear about new conversations in other tabs.
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
