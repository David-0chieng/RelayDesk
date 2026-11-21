"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  IconBell,
  IconBolt,
  IconBriefcase,
  IconClockHour4,
  IconCode,
  IconInbox,
  IconMessageReply,
  IconRobot,
  IconRoute,
  IconTag,
  IconUser,
  IconUsers,
  IconUsersGroup,
  type Icon,
} from "@tabler/icons-react"

import { useDesk } from "@/lib/client/desk-data"
import { cn } from "@/lib/utils"

const SECTIONS: Array<{ title: string; admin?: boolean; items: Array<{ href: string; label: string; icon: Icon; admin?: boolean }> }> = [
  {
    title: "You",
    items: [
      { href: "/settings/profile", label: "Profile", icon: IconUser },
      { href: "/settings/notifications", label: "Notifications", icon: IconBell },
    ],
  },
  {
    title: "Workspace",
    admin: true,
    items: [
      { href: "/settings/workspace", label: "General", icon: IconBriefcase },
      { href: "/settings/business-hours", label: "Business hours", icon: IconClockHour4 },
      { href: "/settings/inboxes", label: "Inboxes", icon: IconInbox },
      { href: "/settings/team", label: "Team members", icon: IconUsers },
      { href: "/settings/teams", label: "Teams", icon: IconUsersGroup },
      { href: "/settings/labels", label: "Labels", icon: IconTag },
      { href: "/settings/canned-responses", label: "Saved replies", icon: IconMessageReply },
    ],
  },
  {
    title: "Automation",
    items: [
      { href: "/settings/macros", label: "Macros", icon: IconBolt },
      { href: "/settings/automation", label: "Rules", icon: IconRobot, admin: true },
      { href: "/settings/sla", label: "SLA policies", icon: IconRoute, admin: true },
      { href: "/settings/developers", label: "API & webhooks", icon: IconCode, admin: true },
    ],
  },
]

export function SettingsNav() {
  const pathname = usePathname()
  const { isAdmin } = useDesk()
  return (
    <nav aria-label="Settings" className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-0 lg:overflow-visible lg:pb-0">
      {SECTIONS.filter((section) => !section.admin || isAdmin).map((section) => (
        <div key={section.title} className="contents lg:block lg:pb-3">
          <p className="hidden px-3 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-desk-ink-3 uppercase lg:block">{section.title}</p>
          {section.items.filter((item) => !item.admin || isAdmin).map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-3 rounded-[10px] px-3 text-[13.5px] font-medium whitespace-nowrap transition-colors",
                  active ? "bg-brand-100 text-desk-ink dark:bg-brand-400/15" : "text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
                )}
              >
                <Icon className="size-[18px] shrink-0" stroke={1.75} />
                {label}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
