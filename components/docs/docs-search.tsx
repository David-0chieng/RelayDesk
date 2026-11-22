"use client"

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { IconArrowNarrowLeft, IconBroadcast, IconChevronRight, IconCornerDownLeft, IconFileText, IconHash, IconSearch } from "@tabler/icons-react"

import { MethodBadge } from "@/components/docs/method-badge"
import type { SearchEntry } from "@/lib/docs/search"
import { cn } from "@/lib/utils"

let indexPromise: Promise<SearchEntry[]> | null = null
const loadIndex = () => (indexPromise ??= fetch("/api/docs/search").then((response) => (response.ok ? response.json() : Promise.reject(new Error("search index")))).catch((error) => {
  indexPromise = null
  throw error
}))

const SUGGESTED = ["/docs/quickstart", "/docs/chat/install", "/docs/api/authentication", "/docs/webhooks", "/docs/api/conversations/create", "/docs/automation/rules"]

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const termsOf = (query: string) => [...new Set(query.toLowerCase().split(/[\s/,.:]+/).filter((term) => term.length > 0))].slice(0, 8)

function score(entry: SearchEntry, terms: string[]) {
  const title = entry.title.toLowerCase()
  const text = entry.text.toLowerCase()
  const crumbs = entry.crumbs.join(" ").toLowerCase()
  let total = 0
  for (const term of terms) {
    const word = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}`)
    if (title === term) total += 40
    else if (title.startsWith(term)) total += 22
    else if (word.test(title)) total += 16
    else if (title.includes(term)) total += 10
    else if (word.test(crumbs)) total += 6
    else if (word.test(text)) total += 4
    else if (text.includes(term)) total += 2
    else return 0
  }
  return total + (entry.kind === "page" ? 4 : entry.kind === "endpoint" ? 3 : entry.kind === "event" ? 2 : 0)
}

/** The matching words wrapped in <mark>. */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>
  const pattern = new RegExp(`(${terms.map(escapeRegExp).sort((a, b) => b.length - a.length).join("|")})`, "gi")
  return (
    <>
      {text.split(pattern).map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="bg-transparent font-semibold text-brand-700 dark:text-brand-300">
            {part}
          </mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        )
      )}
    </>
  )
}

/** ~120 characters of text around the first match. */
function snippet(text: string, terms: string[]) {
  if (!text) return ""
  const lower = text.toLowerCase()
  const at = Math.min(...terms.map((term) => lower.indexOf(term)).filter((index) => index >= 0), Infinity)
  if (!Number.isFinite(at)) return text.length > 120 ? `${text.slice(0, 118)}…` : text
  const start = Math.max(0, at - 40)
  const piece = text.slice(start, start + 120)
  return `${start > 0 ? "…" : ""}${piece}${start + 120 < text.length ? "…" : ""}`
}

function KindIcon({ entry }: { entry: SearchEntry }) {
  if (entry.kind === "endpoint" && entry.method) return <MethodBadge method={entry.method} size="xs" className="mt-0.5" />
  const Icon = entry.kind === "heading" ? IconHash : entry.kind === "event" ? IconBroadcast : IconFileText
  return <Icon className="mt-0.5 size-4 shrink-0 text-desk-ink-3" stroke={1.75} />
}

export function DocsSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState<SearchEntry[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    let alive = true
    // Opening the search again after a failed load tries again.
    loadIndex().then(
      (entries) => {
        if (!alive) return
        setIndex(entries)
        setFailed(false)
      },
      () => alive && setFailed(true)
    )
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => {
      alive = false
      window.removeEventListener("keydown", onKey)
    }
  }, [open, onClose])

  const terms = useMemo(() => termsOf(query), [query])
  const results = useMemo(() => {
    if (!index) return []
    if (!terms.length) return SUGGESTED.map((href) => index.find((entry) => entry.href === href)).filter((entry): entry is SearchEntry => Boolean(entry))
    return index
      .map((entry) => ({ entry, score: score(entry, terms) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((item) => item.entry)
  }, [index, terms])

  // Keep the selection on screen while moving with the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" })
  }, [selected])

  if (!open) return null

  const go = (entry: SearchEntry | undefined) => {
    if (!entry) return
    onClose()
    setQuery("")
    router.push(entry.href)
  }

  let body: ReactNode
  if (!index && failed) body = <p className="px-4 py-8 text-center text-[13.5px] text-desk-ink-3">Search couldn&apos;t load. Check your connection and try again.</p>
  else if (!index) body = <p className="px-4 py-8 text-center text-[13.5px] text-desk-ink-3">Loading…</p>
  else if (!results.length) body = <p className="px-4 py-8 text-center text-[13.5px] text-desk-ink-3">No results for “{query.trim()}”. Try another word.</p>
  else
    body = (
      <>
        {!terms.length ? <p className="px-4 pt-3 pb-1 text-[11.5px] font-medium tracking-wide text-desk-ink-3 uppercase">Popular</p> : null}
        <ul ref={listRef} role="listbox" aria-label="Search results" className="p-2">
          {results.map((entry, position) => {
            const text = entry.kind === "page" || !terms.length ? "" : snippet(entry.text, terms)
            return (
              <li key={`${entry.href}-${position}`} role="option" aria-selected={position === selected} data-index={position}>
                <button
                  type="button"
                  onMouseMove={() => setSelected(position)}
                  onClick={() => go(entry)}
                  className={cn("flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left", position === selected ? "bg-desk-subtle" : "")}
                >
                  <KindIcon entry={entry} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-desk-ink">
                      <Highlight text={entry.title} terms={terms} />
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-desk-ink-3">
                      {entry.crumbs.map((crumb, crumbIndex) => (
                        <Fragment key={crumbIndex}>
                          {crumbIndex ? <IconChevronRight className="size-3 shrink-0" /> : null}
                          <span className="truncate">{crumb}</span>
                        </Fragment>
                      ))}
                    </span>
                    {text ? (
                      <span className="mt-1 line-clamp-2 block text-[12.5px] leading-snug text-desk-ink-3">
                        <Highlight text={text} terms={terms} />
                      </span>
                    ) : null}
                  </span>
                  {position === selected ? <IconCornerDownLeft className="mt-1 size-4 shrink-0 text-desk-ink-4" stroke={1.75} /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      </>
    )

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Search the docs">
      <button type="button" tabIndex={-1} aria-label="Close search" className="absolute inset-0 bg-black/30 md:bg-black/20" onClick={onClose} />
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-desk-surface md:inset-auto md:top-[10px] md:left-1/2 md:max-h-[min(640px,calc(100dvh-40px))] md:w-[680px] md:-translate-x-1/2 md:rounded-xl md:border md:border-desk-line md:shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-desk-line px-3.5">
          <button type="button" onClick={onClose} className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 md:hidden" aria-label="Close search">
            <IconArrowNarrowLeft className="size-5" />
          </button>
          <IconSearch className="hidden size-[18px] text-desk-ink-3 md:block" stroke={1.75} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected(0)
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault()
                setSelected((value) => Math.min(value + 1, results.length - 1))
              } else if (event.key === "ArrowUp") {
                event.preventDefault()
                setSelected((value) => Math.max(value - 1, 0))
              } else if (event.key === "Enter") {
                event.preventDefault()
                go(results[selected])
              }
            }}
            placeholder="Search the docs"
            aria-label="Search the docs"
            className="h-[52px] min-w-0 flex-1 bg-transparent text-[15px] text-desk-ink outline-none placeholder:text-desk-ink-4"
          />
          <kbd className="hidden rounded-md border border-desk-line px-1.5 py-px text-[11px] text-desk-ink-3 md:block">esc</kbd>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
        <div className="hidden items-center gap-4 border-t border-desk-line px-4 py-2.5 text-[12px] text-desk-ink-3 md:flex">
          <span className="flex items-center gap-1.5">
            <kbd className="docs-kbd">↑</kbd>
            <kbd className="docs-kbd">↓</kbd> Select
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="docs-kbd">↵</kbd> Open
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <kbd className="docs-kbd">esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  )
}
