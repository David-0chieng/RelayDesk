"use client"

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { IconMenu2, IconSearch, IconX } from "@tabler/icons-react"

import { RelayDeskMark } from "@/components/relaydesk-logo"
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler"
import { DOCS_NAV } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

import { DocsSearch } from "./docs-search"

const noSubscription = () => () => {}
/** "⌘K" on Apple devices, "Ctrl K" elsewhere (and before hydration). */
const useShortcutLabel = () =>
  useSyncExternalStore(
    noSubscription,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K"
  )

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Docs" className="space-y-7">
      {DOCS_NAV.map((section) => (
        <div key={section.title}>
          <p className="mb-2 px-2.5 text-[12.5px] font-semibold text-desk-ink">{section.title}</p>
          <ul className="space-y-px">
            {section.pages.map((page) => {
              const active = pathname === page.href
              return (
                <li key={page.href}>
                  <Link
                    href={page.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-2.5 py-[5px] text-[14px] transition-colors",
                      active ? "bg-brand-50 font-medium text-brand-800 dark:bg-brand-400/10 dark:text-brand-200" : "text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"
                    )}
                  >
                    {page.title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

export function DocsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const shortcut = useShortcutLabel()
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPath, setMenuPath] = useState(pathname)
  // Navigating closes the phone menu.
  if (menuPath !== pathname) {
    setMenuPath(pathname)
    setMenuOpen(false)
  }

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
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuOpen(false)
    window.addEventListener("keydown", onKey)
    return () => {
      document.documentElement.style.overflow = previous
      window.removeEventListener("keydown", onKey)
    }
  }, [menuOpen])

  return (
    <div className="min-h-dvh bg-desk-surface text-desk-ink">
      <a href="#docs-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-desk-ink focus:px-3 focus:py-2 focus:text-desk-surface">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-desk-line bg-desk-surface/90 backdrop-blur supports-[backdrop-filter]:bg-desk-surface/75">
        <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="-ml-1.5 flex size-9 items-center justify-center rounded-md text-desk-ink-2 hover:bg-desk-subtle lg:hidden"
            aria-label="Open the docs menu"
            aria-expanded={menuOpen}
          >
            <IconMenu2 className="size-5" />
          </button>
          <Link href="/docs" className="flex shrink-0 items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[#12171E]">
              <RelayDeskMark className="size-6" />
            </span>
            <span className="text-[16px] font-semibold tracking-[-0.01em]">RelayDesk</span>
            <span className="text-[16px] text-desk-ink-4">/</span>
            <span className="text-[15px] font-medium text-desk-ink-2">Docs</span>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-4 hidden h-9 w-full max-w-[300px] items-center gap-2 rounded-lg border border-desk-line bg-desk-subtle/60 px-3 text-[14px] text-desk-ink-3 transition-colors hover:border-desk-ink-4 md:flex"
          >
            <IconSearch className="size-4" />
            <span className="flex-1 text-left">Search docs</span>
            <kbd className="rounded border border-desk-line bg-desk-surface px-1.5 font-sans text-[11px] text-desk-ink-3">{shortcut}</kbd>
          </button>

          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={() => setSearchOpen(true)} className="flex size-9 items-center justify-center rounded-md text-desk-ink-2 hover:bg-desk-subtle md:hidden" aria-label="Search docs">
              <IconSearch className="size-[18px]" />
            </button>
            <nav aria-label="Docs sections" className="mr-2 hidden items-center gap-5 text-[14px] lg:flex">
              <Link href="/docs/chat/install" className={cn("hover:text-desk-ink", pathname.startsWith("/docs/chat") ? "text-desk-ink" : "text-desk-ink-3")}>
                Website chat
              </Link>
              <Link href="/docs/api" className={cn("hover:text-desk-ink", pathname.startsWith("/docs/api") ? "text-desk-ink" : "text-desk-ink-3")}>
                API
              </Link>
              <Link href="/docs/webhooks" className={cn("hover:text-desk-ink", pathname.startsWith("/docs/webhooks") ? "text-desk-ink" : "text-desk-ink-3")}>
                Webhooks
              </Link>
            </nav>
            <AnimatedThemeToggler className="flex size-9 items-center justify-center rounded-md text-desk-ink-2 hover:bg-desk-subtle [&_svg]:size-[18px]" />
            <Link
              href="/inbox"
              className="ml-1 hidden h-9 items-center rounded-lg bg-brand-400 px-3.5 text-[14px] font-semibold text-[#2b1a05] shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)] transition-colors hover:bg-brand-300 sm:inline-flex"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1560px]">
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[260px] shrink-0 overflow-y-auto border-r border-desk-line px-4 pt-8 pb-12 lg:block">
          <SidebarNav />
        </aside>
        <main id="docs-main" className="min-w-0 flex-1 px-5 pt-10 pb-24 sm:px-8 lg:px-12 xl:px-14">
          {children}
        </main>
      </div>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Docs menu">
          <button type="button" className="absolute inset-0 bg-black/30" aria-label="Close the docs menu" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col bg-desk-surface shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-desk-line px-4">
              <span className="text-[15px] font-semibold">Docs</span>
              <button type="button" onClick={() => setMenuOpen(false)} className="flex size-9 items-center justify-center rounded-md text-desk-ink-2 hover:bg-desk-subtle" aria-label="Close the docs menu">
                <IconX className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pt-5 pb-10">
              <SidebarNav onNavigate={() => setMenuOpen(false)} />
              <Link href="/inbox" className="mt-8 flex h-10 items-center justify-center rounded-lg bg-brand-400 text-[14px] font-semibold text-[#2b1a05]">
                Open the dashboard
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <DocsSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
