"use client"

import { useState, useSyncExternalStore } from "react"
import { IconCheck, IconCopy } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

/* Which tab people picked (a language, a platform) is remembered and shared by every block with the same key. */
const listeners = new Set<() => void>()
const memory = new Map<string, string>()
const storageKey = (key: string) => `relaydesk-docs:${key}`

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function readChoice(key: string) {
  try {
    return window.localStorage.getItem(storageKey(key)) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

function saveChoice(key: string, value: string) {
  memory.set(key, value)
  try {
    window.localStorage.setItem(storageKey(key), value)
  } catch {}
  listeners.forEach((listener) => listener())
}

export function CopyButton({ text, className, label = "Copy" }: { text: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        } catch {}
      }}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-desk-ink-3 transition-colors hover:bg-desk-line/70 hover:text-desk-ink",
        className
      )}
      aria-label={copied ? "Copied" : label ? `${label} code` : "Copy code"}
    >
      {copied ? <IconCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" /> : <IconCopy className="size-3.5" />}
      {label ? <span>{copied ? "Copied" : label}</span> : null}
    </button>
  )
}

/** The tab to show: the one picked last anywhere with this key, else the first. */
export function useTabChoice<T extends { label: string }>(tabs: T[], syncKey: string | null) {
  const remembered = useSyncExternalStore(
    subscribe,
    () => (syncKey ? readChoice(syncKey) : null),
    () => null
  )
  const [local, setLocal] = useState<string | null>(null)
  const wanted = syncKey ? remembered : local
  return {
    tab: tabs.find((tab) => tab.label === wanted) ?? tabs[0],
    choose: (label: string) => (syncKey ? saveChoice(syncKey, label) : setLocal(label)),
  }
}

export interface RenderedTab {
  label: string
  code: string
  html: string
}

/** Code in several languages (or for several platforms), one visible at a time. */
export function TabbedCode({ tabs, syncKey, title, className }: { tabs: RenderedTab[]; syncKey: string | null; title?: string; className?: string }) {
  const active = useTabChoice(tabs, syncKey)

  return (
    <div className={cn("docs-code not-prose", className)}>
      <div className="flex items-center gap-2 border-b border-[var(--code-line)] pr-1.5 pl-1">
        {title ? <span className="shrink-0 pl-2.5 pr-1 text-[12px] font-medium text-desk-ink-3">{title}</span> : null}
        <div role="tablist" aria-label={title ?? "Language"} className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={tab === active.tab}
              onClick={() => active.choose(tab.label)}
              className={cn(
                "relative shrink-0 px-2.5 py-2.5 text-[12.5px] font-medium transition-colors",
                tab === active.tab
                  ? "text-desk-ink after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full after:bg-brand-500"
                  : "text-desk-ink-3 hover:text-desk-ink"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <CopyButton text={active.tab.code} />
      </div>
      <div role="tabpanel" aria-label={active.tab.label} className="docs-code-body" dangerouslySetInnerHTML={{ __html: active.tab.html }} />
    </div>
  )
}
