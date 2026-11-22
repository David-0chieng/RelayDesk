import type { Metadata } from "next"
import Link from "next/link"
import { IconArrowRight } from "@tabler/icons-react"

export const metadata: Metadata = { title: "Page not found", robots: { index: false } }

const PLACES = [
  { href: "/docs", title: "Docs home", text: "Everything, by topic." },
  { href: "/docs/quickstart", title: "Quickstart", text: "Chat, your first API call and a webhook." },
  { href: "/docs/api", title: "API reference", text: "Every endpoint, with Try it." },
  { href: "/docs/chat", title: "Website chat", text: "Install it, style it, script it." },
]

/** A missing docs page keeps the docs around it, so the search and the sidebar are one click away. */
export default function DocsNotFound() {
  return (
    <div className="mx-auto max-w-[680px] px-5 pt-16 pb-24 sm:px-8 lg:pt-24">
      <p className="text-[14px] font-medium text-brand-700 dark:text-brand-400">404</p>
      <h1 className="mt-2 text-[30px] leading-[1.15] font-semibold tracking-[-0.025em] text-desk-ink sm:text-[36px]">There&apos;s no page here</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-desk-ink-3">
        The link may be old, or the page moved when the docs were reorganized. Press <kbd className="docs-kbd">/</kbd> to search, or start from one of these.
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {PLACES.map((place) => (
          <Link key={place.href} href={place.href} className="docs-card group">
            <span className="docs-card-title flex items-center gap-1.5">
              {place.title}
              <IconArrowRight className="size-4 text-desk-ink-3 transition-transform group-hover:translate-x-0.5" />
            </span>
            <span className="docs-card-text">{place.text}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
