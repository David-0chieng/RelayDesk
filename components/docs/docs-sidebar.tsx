"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { IconChevronRight } from "@tabler/icons-react"

import { DocsIcon } from "@/components/docs/icons"
import { MethodBadge } from "@/components/docs/method-badge"
import type { NavGroup, NavLink, NavTab } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

const itemClass = (active: boolean) =>
  cn(
    "group/item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-left text-[14px] leading-snug transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-400/50",
    active ? "bg-brand-50 font-medium text-brand-800 dark:bg-brand-400/10 dark:text-brand-200" : "text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
  )

function Item({ link, nested = false }: { link: NavLink; nested?: boolean }) {
  const pathname = usePathname()
  const active = pathname === link.href
  return (
    <li>
      <Link href={link.href} aria-current={active ? "page" : undefined} data-active={active || undefined} className={cn(itemClass(active), nested && "py-[6px] text-[13.5px]")}>
        {link.method ? (
          <MethodBadge method={link.method} size="xs" />
        ) : link.icon ? (
          <DocsIcon name={link.icon} className={cn("size-[17px]", active ? "text-brand-600 dark:text-brand-400" : "text-desk-ink-3 group-hover/item:text-desk-ink-2")} />
        ) : null}
        <span className="min-w-0 flex-1">{link.title}</span>
      </Link>
    </li>
  )
}

function Group({ group }: { group: NavGroup }) {
  const pathname = usePathname()
  const containsActive = group.items.some((link) => link.href === pathname)
  const [open, setOpen] = useState(containsActive)
  const [seenPath, setSeenPath] = useState(pathname)
  // Arriving at a page inside the group opens it.
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    if (containsActive && !open) setOpen(true)
  }
  return (
    <li>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={itemClass(false)}>
        {group.icon ? <DocsIcon name={group.icon} className="size-[17px] text-desk-ink-3" /> : null}
        <span className="min-w-0 flex-1">{group.title}</span>
        <IconChevronRight className={cn("size-4 text-desk-ink-4 transition-transform", open && "rotate-90")} stroke={1.75} />
      </button>
      {open ? (
        <ul className="mt-0.5 mb-1 ml-[19px] space-y-px border-l border-desk-line pl-2">
          {group.items.map((link) => (
            <Item key={link.href} link={link} nested />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function DocsSidebar({ tab }: { tab: NavTab }) {
  const ref = useRef<HTMLElement>(null)
  const pathname = usePathname()
  // Keep the current page in view when the sidebar is longer than the screen.
  useEffect(() => {
    const active = ref.current?.querySelector<HTMLElement>("[data-active]")
    const scroller = ref.current?.closest("aside, .overflow-y-auto")
    if (!active || !scroller) return
    const box = active.getBoundingClientRect()
    const area = scroller.getBoundingClientRect()
    if (box.top < area.top + 40 || box.bottom > area.bottom - 40) active.scrollIntoView({ block: "center" })
  }, [pathname])

  return (
    <nav ref={ref} aria-label={`${tab.title} pages`} className="space-y-6">
      {tab.sections.map((section) => (
        <div key={section.title}>
          <p className="mb-1.5 flex items-center gap-2 px-2.5 text-[13px] font-semibold text-desk-ink">
            <DocsIcon name={section.icon} className="size-4 text-desk-ink-2" />
            {section.title}
          </p>
          <ul className="space-y-px">
            {section.items.map((item) => (item.kind === "group" ? <Group key={item.title} group={item} /> : <Item key={item.href} link={item} />))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
