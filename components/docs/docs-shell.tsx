"use client"

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { IconChevronRight, IconMenu2, IconSearch, IconX } from "@tabler/icons-react"

import { DocsSearch } from "@/components/docs/docs-search"
import { DocsSidebar } from "@/components/docs/docs-sidebar"
import { DocsIcon } from "@/components/docs/icons"
import { RelayDeskMark } from "@/components/relaydesk-logo"
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler"
import type { NavLink, NavTab } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

const noSubscription = () => () => {}
/** "⌘K" on Apple devices, "Ctrl K" elsewhere (and before hydration). */
const useShortcutLabel = () =>
  useSyncExternalStore(
    noSubscription,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K"
  )

function linksOf(tab: NavTab): (NavLink & { section: string; group?: string })[] {
  return tab.sections.flatMap((section) =>
    section.items.flatMap((item) => (item.kind === "link" ? [{ ...item, section: section.title }] : item.items.map((link) => ({ ...link, section: section.title, group: item.title }))))
  )
}

/** The tab a URL belongs to: the one listing it, else the one whose area it's in. */
export function activeTab(nav: NavTab[], pathname: string) {
  return (
    nav.find((tab) => linksOf(tab).some((link) => link.href === pathname)) ??
    [...nav].sort((a, b) => b.href.length - a.href.length).find((tab) => tab.href !== "/docs" && pathname.startsWith(tab.href)) ??
    nav[0]
  )
}

export function DocsShell({ nav, children }: { nav: NavTab[]; children: ReactNode }) {
  const pathname = usePathname()
  const shortcut = useShortcutLabel()
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(pathname)
  // Navigating closes the phone menu and the search.
  if (menuPath !== pathname) {
    setMenuPath(pathname)
    setMenuOpen(false)
    setSearchOpen(false)
  }
  const tab = activeTab(nav, pathname)
  const here = useMemo(() => linksOf(tab).find((link) => link.href === pathname), [tab, pathname])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      if ((event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setSearchOpen((open) => !open)
      } else if (event.key === "/" && !typing) {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false)
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  return (
    <div className="docs-root min-h-dvh bg-desk-surface text-desk-ink antialiased">
      <header className="docs-header sticky top-0 z-40 border-b border-desk-line bg-desk-surface/90 backdrop-blur-md supports-[backdrop-filter]:bg-desk-surface/80">
        <div className="mx-auto flex h-14 max-w-[1520px] items-center gap-3 px-4 sm:px-6 lg:h-16 lg:px-8">
          <Link href="/docs" className="flex shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-brand-400/50" aria-label="RelayDesk Docs">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#12171E]">
              <RelayDeskMark className="size-6" />
            </span>
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-desk-ink">RelayDesk</span>
            <span className="rounded-md border border-desk-line px-1.5 py-px text-[11.5px] font-medium text-desk-ink-3">Docs</span>
          </Link>

          <div className="relative ml-auto hidden md:block lg:ml-10">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-9 w-[260px] items-center gap-2 rounded-lg border border-desk-line bg-desk-subtle/60 pr-2 pl-3 text-[13.5px] text-desk-ink-3 transition-colors outline-none hover:border-desk-ink-4/50 hover:text-desk-ink-2 focus-visible:ring-3 focus-visible:ring-brand-400/40 xl:w-[320px]"
            >
              <IconSearch className="size-4 shrink-0" stroke={1.75} />
              <span className="flex-1 text-left">Search…</span>
              <kbd className="rounded-md border border-desk-line bg-desk-surface px-1.5 py-px font-sans text-[11px] text-desk-ink-3" suppressHydrationWarning>
                {shortcut}
              </kbd>
            </button>
          </div>

          <nav aria-label="RelayDesk" className="ml-auto hidden items-center gap-1 lg:flex">
            {[
              ["Product", "/"],
              ["Pricing", "/#pricing"],
              ["Changelog", "/docs/changelog"],
            ].map(([label, href]) => (
              <Link key={href} href={href} className="rounded-md px-2.5 py-1.5 text-[14px] text-desk-ink-2 transition-colors hover:text-desk-ink">
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 md:ml-2 lg:ml-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex size-9 items-center justify-center rounded-lg text-desk-ink-2 hover:bg-desk-subtle md:hidden"
              aria-label="Search the docs"
            >
              <IconSearch className="size-[18px]" stroke={1.75} />
            </button>
            <AnimatedThemeToggler
              className="inline-flex size-9 items-center justify-center rounded-lg text-desk-ink-2 transition-colors hover:bg-desk-subtle hover:text-desk-ink [&_svg]:size-[18px]"
              aria-label="Toggle dark mode"
            />
            <Link
              href="/inbox"
              className="ml-1.5 hidden h-9 items-center rounded-lg bg-brand-500 px-3.5 text-[13.5px] font-semibold text-brand-950 transition-colors hover:bg-brand-400 sm:inline-flex"
            >
              Dashboard
            </Link>
          </div>
        </div>

        {/* Tabs (desktop) */}
        <div className="mx-auto hidden h-12 max-w-[1520px] items-end gap-6 px-8 lg:flex">
          {nav.map((item) => {
            const active = item.id === tab.id
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-full items-center gap-2 text-[14px] font-medium transition-colors",
                  active ? "text-desk-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand-500" : "text-desk-ink-3 hover:text-desk-ink"
                )}
              >
                <DocsIcon name={item.icon} className={cn("size-[17px]", active ? "text-brand-600 dark:text-brand-400" : "")} />
                {item.title}
              </Link>
            )
          })}
        </div>

        {/* Menu and breadcrumb (phones and tablets) */}
        <div className="flex h-12 items-center gap-2 border-t border-desk-line px-3 sm:px-5 lg:hidden">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-desk-ink-2 hover:bg-desk-subtle"
            aria-label="Open the docs menu"
            aria-expanded={menuOpen}
          >
            <IconMenu2 className="size-5" stroke={1.75} />
          </button>
          <p className="flex min-w-0 items-center gap-1.5 text-[14px]">
            <span className="shrink-0 text-desk-ink-3">{here?.group ?? here?.section ?? tab.title}</span>
            <IconChevronRight className="size-3.5 shrink-0 text-desk-ink-4" />
            <span className="truncate font-medium text-desk-ink">{here?.title ?? ""}</span>
          </p>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1520px]">
        <aside className="docs-sidebar sticky hidden w-[288px] shrink-0 overflow-y-auto border-r border-desk-line/60 px-4 pt-6 pb-16 lg:block">
          <DocsSidebar tab={tab} />
        </aside>
        <main id="docs-main" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      <DocsSearch open={searchOpen} onClose={() => setSearchOpen(false)} />

      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Docs menu">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Close the docs menu" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(340px,88vw)] flex-col bg-desk-surface shadow-2xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-desk-line px-4">
              <span className="text-[15px] font-semibold">Docs</span>
              <button type="button" onClick={() => setMenuOpen(false)} className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-desk-subtle" aria-label="Close the docs menu">
                <IconX className="size-5" stroke={1.75} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pt-3 pb-10">
              <div className="mb-5 grid grid-cols-2 gap-1.5">
                {nav.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[13.5px] font-medium",
                      item.id === tab.id ? "border-brand-400/60 bg-brand-50 text-brand-800 dark:bg-brand-400/10 dark:text-brand-200" : "border-desk-line text-desk-ink-2"
                    )}
                  >
                    <DocsIcon name={item.icon} className="size-4" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                ))}
              </div>
              <DocsSidebar tab={tab} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
