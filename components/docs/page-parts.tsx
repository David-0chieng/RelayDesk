import "server-only"

import Link from "next/link"
import type { ReactNode } from "react"
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react"

import { Markdown } from "@/components/docs/markdown"
import { CopyPageMenu, DocsToc, PageFeedback } from "@/components/docs/page-chrome"
import type { MarkdownPage } from "@/lib/docs/content"
import { prepareMarkdown } from "@/lib/docs/markdown"
import { docsEntry, docsNeighbours } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

export function PageHeader({ href, title, description, eyebrow, children }: { href: string; title: string; description?: ReactNode; eyebrow?: string; children?: ReactNode }) {
  const entry = docsEntry(href)
  return (
    <header className="mb-8">
      <p className="mb-2 text-[14px] font-medium text-brand-700 dark:text-brand-400">{eyebrow ?? entry?.group ?? entry?.section}</p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="text-[30px] leading-[1.15] font-semibold tracking-[-0.025em] text-desk-ink sm:text-[36px]">{title}</h1>
        <div className="order-last self-start sm:order-none sm:pt-1.5">
          <CopyPageMenu href={href} />
        </div>
        {description ? <p className="text-[17px] leading-relaxed text-desk-ink-3 sm:hidden">{description}</p> : null}
      </div>
      {description ? <p className="mt-3 hidden max-w-[640px] text-[18px] leading-relaxed text-desk-ink-3 sm:block">{description}</p> : null}
      {children}
    </header>
  )
}

export function PageFooter({ href, className }: { href: string; className?: string }) {
  const { previous, next } = docsNeighbours(href)
  return (
    <footer className={cn("mt-16", className)}>
      <div className="flex min-h-10 items-center">
        <PageFeedback href={href} />
      </div>
      <nav aria-label="Previous and next pages" className="mt-10 grid grid-cols-2 gap-4 border-t border-desk-line pt-6 pb-4">
        {previous ? (
          <Link href={previous.href} className="group flex items-center gap-1.5 text-[14px] text-desk-ink-2 hover:text-desk-ink">
            <IconChevronLeft className="size-4 shrink-0 text-desk-ink-3 transition-transform group-hover:-translate-x-0.5" />
            <span className="truncate">{previous.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={next.href} className="group flex items-center justify-end gap-1.5 text-right text-[14px] text-desk-ink-2 hover:text-desk-ink">
            <span className="truncate">{next.title}</span>
            <IconChevronRight className="size-4 shrink-0 text-desk-ink-3 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : null}
      </nav>
    </footer>
  )
}

/** A hand-written page: the article in the middle and "On this page" on the right. */
export function MarkdownArticle({ page }: { page: MarkdownPage }) {
  const prepared = prepareMarkdown(page.body)
  return (
    <div className="flex gap-12 px-5 pt-8 pb-12 sm:px-8 lg:px-12 lg:pt-10 xl:gap-16">
      <article className="mx-auto w-full max-w-[760px] min-w-0" data-docs-article>
        <PageHeader href={page.href} title={page.title} description={page.description} />
        <Markdown prepared={prepared} />
        <PageFooter href={page.href} />
      </article>
      <aside className="sticky top-[136px] hidden max-h-[calc(100dvh-160px)] w-[232px] shrink-0 self-start overflow-y-auto xl:block">
        <DocsToc entries={prepared.toc} />
      </aside>
    </div>
  )
}
