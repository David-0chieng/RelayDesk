"use client"

import { Suspense, type ReactNode } from "react"

import { DemoBanner } from "@/components/desk/demo-banner"
import { ShortcutsDialog } from "@/components/desk/shortcuts"
import { Sidebar } from "@/components/desk/sidebar"
import { TopBar } from "@/components/desk/top-bar"

/** Sidebar + top bar around every dashboard page. */
export function DeskShell({ children }: { children: ReactNode }) {
  return (
    <div className="isolate flex h-dvh flex-col overflow-hidden bg-desk-canvas font-sans text-desk-ink antialiased">
      <DemoBanner />
      <div className="flex min-h-0 flex-1">
        <Suspense fallback={<div className="hidden w-[220px] shrink-0 bg-desk-rail lg:block" />}>
          <Sidebar className="hidden lg:block" />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<div className="h-[80px] shrink-0 border-b border-desk-line bg-desk-surface" />}>
            <TopBar />
          </Suspense>
          {children}
        </div>
      </div>
      <ShortcutsDialog />
    </div>
  )
}

/** Scrollable content area with a page title, used by everything except the inbox. */
export function DeskPage({
  title,
  description,
  actions,
  children,
  width = "max-w-[1400px]",
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  width?: string
}) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]">
      <div className={`mx-auto w-full ${width} px-3 pt-5 pb-10 sm:px-5 lg:px-[30px]`}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold tracking-[-0.015em] text-desk-ink">{title}</h1>
            {description ? <p className="mt-1 text-[13px] text-desk-ink-3">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {children}
      </div>
    </main>
  )
}
