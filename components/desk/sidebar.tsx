"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTransition } from "react"
import {
  IconArrowLeft,
  IconAt,
  IconBook2,
  IconChartBar,
  IconChevronDown,
  IconFileAnalytics,
  IconFolder,
  IconKeyboard,
  IconLogout,
  IconMessages,
  IconPlus,
  IconSettings,
  IconUserCircle,
  IconUserQuestion,
  IconUsers,
  IconUsersGroup,
  type Icon,
} from "@tabler/icons-react"

import { signOut } from "@/app/(auth)/actions"
import { RelayDeskMark } from "@/components/relaydesk-logo"
import { AgentAvatar, ChannelIcon, PresenceDot } from "@/components/desk/parts"
import { folderHref } from "@/components/desk/inbox/params"
import { openShortcuts } from "@/components/desk/shortcuts"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDesk, useFolderCounts } from "@/lib/client/desk-data"
import { useSetAvailability, AVAILABILITY_OPTIONS } from "@/components/desk/availability"
import type { Availability } from "@/lib/shared/types"
import { cn } from "@/lib/utils"

const itemBase =
  "relative flex w-full items-center gap-[13px] rounded-lg px-3 text-left text-[12px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-400/70"
const activeItem =
  "my-px h-[38px] bg-[linear-gradient(90deg,#45392a_0%,#6b593d_38%,#7d6948_70%,#846d4a_100%)] font-semibold text-white"
const idleItem = "h-7 hover:bg-white/[0.06] hover:text-white"

const ActiveMarker = () => <span className="absolute top-1/2 -left-3 h-[34px] w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400" />

function Count({ value, active }: { value: number | undefined; active: boolean }) {
  if (!value) return null
  return (
    <span
      className={cn(
        "shrink-0 text-[11px] font-semibold tabular-nums",
        active ? "inline-flex h-5 items-center rounded-full bg-brand-400 px-2 font-bold text-brand-950" : "text-[#eaebed]"
      )}
    >
      {value > 999 ? "999+" : value}
    </span>
  )
}

function NavItem({
  href,
  label,
  icon,
  active,
  count,
  onNavigate,
}: {
  href: string
  label: string
  icon: React.ReactNode
  active: boolean
  count?: number
  onNavigate?: () => void
}) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} onClick={onNavigate} className={cn(itemBase, active ? activeItem : idleItem)}>
      {active && <ActiveMarker />}
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Count value={count} active={active} />
    </Link>
  )
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="mt-3 mb-1 flex items-center justify-between px-3">
      <span className="text-[10px] font-semibold tracking-[0.08em] text-[#8f96a3] uppercase">{children}</span>
      {action ? (
        <Link href={action.href} aria-label={action.label} title={action.label} className="rounded p-0.5 text-[#8f96a3] hover:bg-white/[0.06] hover:text-white">
          <IconPlus className="size-3.5" />
        </Link>
      ) : null}
    </div>
  )
}

const VIEWS: Array<{ view: string; label: string; icon: Icon; countKey: "mine" | "unassigned" | "all" | "mentions" }> = [
  { view: "mine", label: "Mine", icon: IconUserCircle, countKey: "mine" },
  { view: "unassigned", label: "Unassigned", icon: IconUserQuestion, countKey: "unassigned" },
  { view: "all", label: "All conversations", icon: IconMessages, countKey: "all" },
  { view: "mentions", label: "Mentions", icon: IconAt, countKey: "mentions" },
]

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const desk = useDesk()
  const counts = useFolderCounts()
  const pathname = usePathname()
  const search = useSearchParams()
  const onInbox = pathname === "/inbox"
  const current = {
    view: search.get("view") ?? "all",
    inbox: search.get("inbox"),
    team: search.get("team"),
    label: search.get("label"),
    folder: search.get("folder"),
  }
  // A saved folder owns the highlight while it's open, whatever filters it carries.
  const plainInbox = onInbox && !current.folder
  const inFolder = plainInbox && !current.inbox && !current.team && !current.label
  const myTeams = desk.isAdmin ? desk.teams : desk.teams.filter((team) => team.memberIds.includes(desk.me.id))
  const icon = (Glyph: Icon, active: boolean) => <Glyph className="size-4 shrink-0 text-[#e8eaef]" stroke={active ? 2 : 1.75} />

  const pages: Array<{ href: string; label: string; icon: Icon; admin?: boolean }> = [
    { href: "/customers", label: "Customers", icon: IconUsers },
    { href: "/analytics", label: "Analytics", icon: IconChartBar },
    { href: "/reports", label: "Reports", icon: IconFileAnalytics },
    { href: "/help-center", label: "Help center", icon: IconBook2, admin: true },
    { href: "/settings", label: "Settings", icon: IconSettings },
  ]

  return (
    <div className="flex h-full flex-col bg-desk-rail text-[#dbdee4]">
      <Link href="/inbox" onClick={onNavigate} className="flex h-[80px] shrink-0 items-center gap-2 pt-3 pr-4 pl-[22px]" aria-label="RelayDesk inbox">
        <RelayDeskMark className="size-[50px]" />
        <span className="min-w-0 leading-none">
          <span className="block text-[19px] font-bold tracking-[-0.01em] text-white">RelayDesk</span>
          <span className="mt-[7px] block truncate text-[10px] font-medium text-[#cbb793]">{desk.workspace.name}</span>
        </span>
      </Link>

      <nav
        aria-label="Conversations"
        className="min-h-0 flex-1 overflow-y-auto px-3 pt-2.5 pb-2 [scrollbar-color:rgb(255_255_255/0.14)_transparent] [scrollbar-width:thin]"
      >
        {VIEWS.map((item) => {
          const active = inFolder && current.view === item.view
          return (
            <NavItem
              key={item.view}
              href={item.view === "all" ? "/inbox" : `/inbox?view=${item.view}`}
              label={item.label}
              icon={icon(item.icon, active)}
              active={active}
              count={counts[item.countKey]}
              onNavigate={onNavigate}
            />
          )
        })}

        {desk.folders.length ? (
          <>
            <SectionTitle>Folders</SectionTitle>
            {desk.folders.map((folder) => {
              const active = onInbox && current.folder === folder.id
              return <NavItem key={folder.id} href={folderHref(folder)} label={folder.name} icon={icon(IconFolder, active)} active={active} onNavigate={onNavigate} />
            })}
          </>
        ) : null}

        {desk.inboxes.length ? (
          <>
            <SectionTitle action={desk.isAdmin ? { href: "/settings/inboxes/new", label: "Add an inbox" } : undefined}>Inboxes</SectionTitle>
            {desk.inboxes.map((inbox) => {
              const active = plainInbox && current.inbox === inbox.id
              return (
                <NavItem
                  key={inbox.id}
                  href={`/inbox?inbox=${inbox.id}`}
                  label={inbox.name}
                  icon={<ChannelIcon channel={inbox.channel} className="size-4 text-[#e8eaef]" />}
                  active={active}
                  count={counts.byInbox[inbox.id]}
                  onNavigate={onNavigate}
                />
              )
            })}
          </>
        ) : null}

        {myTeams.length ? (
          <>
            <SectionTitle>Teams</SectionTitle>
            {myTeams.map((team) => {
              const active = plainInbox && current.team === team.id
              return (
                <NavItem
                  key={team.id}
                  href={`/inbox?team=${team.id}`}
                  label={team.name}
                  icon={icon(IconUsersGroup, active)}
                  active={active}
                  count={counts.byTeam[team.id]}
                  onNavigate={onNavigate}
                />
              )
            })}
          </>
        ) : null}

        {desk.labels.length ? (
          <>
            <SectionTitle>Labels</SectionTitle>
            {desk.labels.map((label) => {
              const active = plainInbox && current.label === label.id
              return (
                <NavItem
                  key={label.id}
                  href={`/inbox?label=${label.id}`}
                  label={label.name}
                  icon={<span className="mx-[3px] size-2.5 shrink-0 rounded-full" style={{ backgroundColor: label.color }} />}
                  active={active}
                  count={counts.byLabel[label.id]}
                  onNavigate={onNavigate}
                />
              )
            })}
          </>
        ) : null}

        <div className="mx-2 my-2 h-px bg-white/[0.07]" />
        {pages
          .filter((page) => !page.admin || desk.isAdmin)
          .map((page) => {
            const active = pathname === page.href || pathname.startsWith(`${page.href}/`)
            return <NavItem key={page.href} href={page.href} label={page.label} icon={icon(page.icon, active)} active={active} onNavigate={onNavigate} />
          })}
      </nav>

      <UserMenu />
    </div>
  )
}

function UserMenu() {
  const desk = useDesk()
  const setAvailability = useSetAvailability()
  const [signingOut, startSignOut] = useTransition()
  const me = desk.me

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="mx-1.5 mt-1 mb-1.5 flex h-12 shrink-0 items-center gap-3 rounded-lg px-1.5 text-left outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-brand-400/70"
          />
        }
      >
        <span className="relative">
          <AgentAvatar agent={me} size={40} className="rounded-full ring-[1.5px] ring-[#3d4a5f]" />
          <PresenceDot availability={me.availability} online className="absolute right-0 bottom-0 ring-2 ring-desk-rail" size={11} />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-semibold text-white">{me.name}</span>
          <span className="block truncate text-[10.5px] text-[#b6bcc0]">{me.jobTitle || (me.role === "admin" ? "Administrator" : "Support agent")}</span>
        </span>
        <IconChevronDown className="size-4 shrink-0 text-[#d2d3d6]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Availability</DropdownMenuLabel>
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
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/settings/profile" />}>
          <IconUserCircle />
          Your profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={openShortcuts}>
          <IconKeyboard />
          Keyboard shortcuts
          <span className="ml-auto text-xs text-muted-foreground">?</span>
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/" />}>
          <IconArrowLeft />
          Back to website
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signingOut} onClick={() => startSignOut(() => signOut())}>
          <IconLogout />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Sidebar({ className }: { className?: string }) {
  return (
    <aside className={cn("w-[220px] shrink-0", className)}>
      <SidebarContent />
    </aside>
  )
}

