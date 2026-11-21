"use client"

import { useEffect, useState, useSyncExternalStore } from "react"

interface TocItem {
  id: string
  text: string
  level: 2 | 3
}

const EMPTY: TocItem[] = []
const SELECTOR = "[data-docs-article] .docs-prose :is(h2, h3)[id]"
let cache: { key: string; items: TocItem[] } = { key: "", items: EMPTY }

/** The page's headings, read from the DOM; the same array comes back until they change. */
function readHeadings() {
  const headings = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR))
  const key = headings.map((heading) => `${heading.id}:${heading.textContent}`).join("|")
  if (key !== cache.key) {
    cache = { key, items: headings.map((heading) => ({ id: heading.id, text: heading.textContent?.trim() ?? "", level: heading.tagName === "H2" ? 2 : 3 })) }
  }
  return cache.items
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}

export function DocsToc() {
  const items = useSyncExternalStore(subscribe, readHeadings, () => EMPTY)
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    if (!items.length) return
    const visible = new Map<string, boolean>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting)
        // The first heading in the top part of the screen; otherwise keep the last one we passed.
        const current = items.find((item) => visible.get(item.id))
        if (current) setActive(current.id)
      },
      { rootMargin: "-72px 0px -65% 0px" }
    )
    for (const item of items) {
      const element = document.getElementById(item.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [items])

  if (items.length < 2) return <div className="hidden w-56 shrink-0 xl:block" />
  return (
    <nav aria-label="On this page" className="sticky top-[84px] hidden max-h-[calc(100dvh-104px)] w-56 shrink-0 self-start overflow-y-auto pb-8 xl:block">
      <p className="mb-3 text-[12.5px] font-semibold text-desk-ink">On this page</p>
      <ul className="space-y-0.5 border-l border-desk-line">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active === item.id ? "location" : undefined}
              className={
                "-ml-px block border-l py-1 text-[13px] leading-snug transition-colors " +
                (item.level === 3 ? "pl-6 " : "pl-3.5 ") +
                (active === item.id ? "border-brand-500 font-medium text-desk-ink" : "border-transparent text-desk-ink-3 hover:border-desk-ink-4 hover:text-desk-ink")
              }
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
