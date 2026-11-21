"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { IconArrowRight, IconFileText, IconSearch } from "@tabler/icons-react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { DOCS_PAGES } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

const SUGGESTED = ["/docs/quickstart", "/docs/chat/install", "/docs/api/authentication", "/docs/webhooks"]

/** Every word has to appear somewhere; matches in the title count most. */
function search(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return DOCS_PAGES.filter((page) => SUGGESTED.includes(page.href))
  return DOCS_PAGES.map((page) => {
    const title = page.title.toLowerCase()
    const rest = `${page.section} ${page.description} ${page.keywords ?? ""}`.toLowerCase()
    let score = 0
    for (const word of words) {
      if (title.startsWith(word)) score += 6
      else if (title.includes(word)) score += 4
      else if (rest.includes(word)) score += 1
      else return null
    }
    return { page, score }
  })
    .filter((result) => result !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((result) => result.page)
}

export function DocsSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const results = useMemo(() => search(query), [query])
  const current = Math.min(selected, Math.max(0, results.length - 1))

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" })
  }, [current])

  const go = (href: string) => {
    onOpenChange(false)
    setQuery("")
    router.push(href)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setQuery("")
      }}
    >
      <DialogContent showCloseButton={false} className="top-[12vh] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[580px]">
        <DialogTitle className="sr-only">Search the docs</DialogTitle>
        <div className="flex items-center gap-2.5 border-b border-desk-line px-4">
          <IconSearch className="size-[18px] shrink-0 text-desk-ink-3" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelected(0)
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault()
                setSelected(Math.min(current + 1, results.length - 1))
              } else if (event.key === "ArrowUp") {
                event.preventDefault()
                setSelected(Math.max(current - 1, 0))
              } else if (event.key === "Enter" && results[current]) {
                event.preventDefault()
                go(results[current].href)
              }
            }}
            placeholder="Search the docs…"
            aria-label="Search the docs"
            role="combobox"
            aria-expanded="true"
            aria-controls="docs-search-results"
            aria-activedescendant={results[current] ? `docs-search-${current}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-desk-ink outline-none placeholder:text-desk-ink-4"
          />
          <kbd className="hidden rounded border border-desk-line px-1.5 py-0.5 font-sans text-[11px] text-desk-ink-3 sm:inline">Esc</kbd>
        </div>
        <div className="max-h-[min(60vh,440px)] overflow-y-auto p-2">
          {!query.trim() ? <p className="px-2.5 pt-1.5 pb-2 text-[12px] font-medium text-desk-ink-3">Popular</p> : null}
          {results.length ? (
            <ul id="docs-search-results" role="listbox" ref={listRef}>
              {results.map((page, index) => (
                <li key={page.href} id={`docs-search-${index}`} role="option" aria-selected={index === current} data-index={index}>
                  <button
                    type="button"
                    onClick={() => go(page.href)}
                    onMouseMove={() => setSelected(index)}
                    className={cn("flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left", index === current ? "bg-desk-subtle" : "")}
                  >
                    <IconFileText className="mt-0.5 size-4 shrink-0 text-desk-ink-3" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className="font-medium text-desk-ink">{page.title}</span>
                        <span className="truncate text-[12px] text-desk-ink-4">{page.section}</span>
                      </span>
                      <span className="mt-0.5 line-clamp-1 block text-[13px] text-desk-ink-3">{page.description}</span>
                    </span>
                    {index === current ? <IconArrowRight className="mt-0.5 size-4 shrink-0 text-desk-ink-3" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-8 text-center text-[14px] text-desk-ink-3">
              Nothing matches “{query.trim()}”. Try a shorter word, like <span className="text-desk-ink">key</span> or <span className="text-desk-ink">webhook</span>.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
