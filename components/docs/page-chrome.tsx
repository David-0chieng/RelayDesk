"use client"

import { useEffect, useRef, useState } from "react"
import {
  IconAlignLeft,
  IconArrowUpRight,
  IconBrandOpenai,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconLoader2,
  IconMarkdown,
  IconSparkles,
  IconThumbDown,
  IconThumbUp,
  IconWorldSearch,
} from "@tabler/icons-react"

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { TocEntry } from "@/lib/docs/markdown"
import { cn } from "@/lib/utils"

/* ───────── Copy page ───────── */

/** The Markdown copy of a page: /docs/x.md (and /docs.md for the home page). */
export const markdownHref = (href: string) => `${href}.md`

const aiPrompt = (url: string) => `Read ${url} so I can ask questions about it.`

export function CopyPageMenu({ href }: { href: string }) {
  const [state, setState] = useState<"idle" | "copying" | "copied" | "failed">("idle")

  async function copy() {
    setState("copying")
    const markdown = fetch(markdownHref(href)).then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
    try {
      // Safari only allows a clipboard write that starts inside the click, so hand it the pending
      // text instead of waiting for the download first.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard
          .write([new ClipboardItem({ "text/plain": markdown.then((text) => new Blob([text], { type: "text/plain" })) })])
          .catch(async () => navigator.clipboard.writeText(await markdown))
      } else {
        await navigator.clipboard.writeText(await markdown)
      }
      setState("copied")
    } catch {
      setState("failed")
    }
    setTimeout(() => setState("idle"), 1800)
  }

  const open = (target: string) => window.open(target, "_blank", "noopener,noreferrer")
  const absolute = () => `${window.location.origin}${markdownHref(href)}`
  const items = [
    { icon: IconCopy, title: "Copy page", text: "Copy page as Markdown for LLMs", onClick: copy },
    { icon: IconMarkdown, title: "View as Markdown", text: "View this page as plain text", external: true, onClick: () => open(markdownHref(href)) },
    { icon: IconBrandOpenai, title: "Open in ChatGPT", text: "Ask questions about this page", external: true, onClick: () => open(`https://chatgpt.com/?hints=search&q=${encodeURIComponent(aiPrompt(absolute()))}`) },
    { icon: IconSparkles, title: "Open in Claude", text: "Ask questions about this page", external: true, onClick: () => open(`https://claude.ai/new?q=${encodeURIComponent(aiPrompt(absolute()))}`) },
    { icon: IconWorldSearch, title: "Open in Perplexity", text: "Ask questions about this page", external: true, onClick: () => open(`https://www.perplexity.ai/search/new?q=${encodeURIComponent(aiPrompt(absolute()))}`) },
  ]

  return (
    <div className="flex shrink-0 items-stretch rounded-lg border border-desk-line bg-desk-surface text-[13px] font-medium text-desk-ink-2 shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
      <button type="button" onClick={copy} className="inline-flex h-8 items-center gap-1.5 rounded-l-lg pr-2.5 pl-3 transition-colors hover:bg-desk-subtle hover:text-desk-ink" aria-live="polite">
        {state === "copying" ? (
          <IconLoader2 className="size-4 animate-spin" />
        ) : state === "copied" ? (
          <IconCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <IconCopy className="size-4" stroke={1.75} />
        )}
        {state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : "Copy page"}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex w-8 items-center justify-center rounded-r-lg border-l border-desk-line transition-colors outline-none hover:bg-desk-subtle hover:text-desk-ink focus-visible:ring-2 focus-visible:ring-brand-400/50" aria-label="More ways to use this page">
          <IconChevronDown className="size-4" stroke={1.75} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6} className="w-[264px] p-1.5">
          {items.map((item) => (
            <DropdownMenuItem key={item.title} onClick={item.onClick} className="items-start gap-3 rounded-md px-2.5 py-2">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-desk-line bg-desk-surface">
                <item.icon className="size-4 text-desk-ink-2" stroke={1.75} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-[13.5px] font-medium text-desk-ink">
                  {item.title}
                  {item.external ? <IconArrowUpRight className="size-3.5 text-desk-ink-3" /> : null}
                </span>
                <span className="block text-[12px] text-desk-ink-3">{item.text}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/* ───────── Was this page helpful? ───────── */

export function PageFeedback({ href }: { href: string }) {
  const [step, setStep] = useState<"ask" | "comment" | "sending" | "done" | "error">("ask")
  // The saved vote's token, or null if saving it failed. A note waits for it, so it can't make a second answer.
  const voted = useRef<Promise<string | null> | null>(null)
  const [helpful, setHelpful] = useState<boolean | null>(null)
  const [comment, setComment] = useState("")

  function vote(value: boolean) {
    setHelpful(value)
    setStep(value ? "done" : "comment")
    voted.current = fetch("/api/docs/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: href, helpful: value }) })
      .then(async (response) => (response.ok ? (((await response.json()) as { token?: string }).token ?? null) : null))
      .catch(() => null)
  }

  async function send() {
    if (!comment.trim()) return setStep("done")
    setStep("sending")
    try {
      // Normally the vote is saved and this adds the note to it; if saving it failed, send both together.
      const token = await voted.current
      const response = token
        ? await fetch("/api/docs/feedback", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, comment }) })
        : await fetch("/api/docs/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: href, helpful: false, comment }) })
      setStep(response.ok ? "done" : "error")
    } catch {
      setStep("error")
    }
  }

  if (step === "done") {
    return <p className="text-[14px] text-desk-ink-3">{helpful ? "Thanks for letting us know." : "Thanks. We read every note and use them to fix the docs."}</p>
  }
  if (step === "comment" || step === "sending" || step === "error") {
    return (
      <form
        className="w-full space-y-2.5"
        onSubmit={(event) => {
          event.preventDefault()
          void send()
        }}
      >
        <label htmlFor="docs-feedback" className="block text-[14px] text-desk-ink-2">
          What was missing or wrong? <span className="text-desk-ink-4">(optional)</span>
        </label>
        <textarea
          id="docs-feedback"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={3}
          maxLength={2000}
          autoFocus
          className="w-full resize-y rounded-lg border border-desk-line bg-desk-surface px-3 py-2 text-[14px] text-desk-ink outline-none focus:border-brand-400 focus:ring-3 focus:ring-brand-400/20"
        />
        <div className="flex items-center gap-2">
          <button type="submit" disabled={step === "sending"} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-[13px] font-semibold text-brand-950 hover:bg-brand-400 disabled:opacity-60">
            {step === "sending" ? <IconLoader2 className="size-3.5 animate-spin" /> : null}
            Send
          </button>
          <button type="button" onClick={() => setStep("done")} className="h-8 rounded-lg px-2.5 text-[13px] text-desk-ink-3 hover:text-desk-ink">
            Skip
          </button>
          {step === "error" ? <span className="text-[13px] text-red-600 dark:text-red-400">That didn&apos;t send. Try again?</span> : null}
        </div>
      </form>
    )
  }
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <p className="text-[14px] text-desk-ink-3">Was this page helpful?</p>
      <div className="flex gap-2">
        {[
          { value: true, label: "Yes", Icon: IconThumbUp },
          { value: false, label: "No", Icon: IconThumbDown },
        ].map(({ value, label, Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => vote(value)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-desk-line px-3 text-[13px] font-medium text-desk-ink-2 transition-colors hover:border-desk-ink-4/60 hover:text-desk-ink"
          >
            <Icon className="size-4" stroke={1.75} />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ───────── On this page ───────── */

export function DocsToc({ entries }: { entries: TocEntry[] }) {
  const [active, setActive] = useState<string | null>(entries[0]?.id ?? null)

  useEffect(() => {
    if (!entries.length) return
    const visible = new Map<string, boolean>()
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) visible.set(record.target.id, record.isIntersecting)
        // The first heading in the top part of the screen; otherwise keep the last one we passed.
        const current = entries.find((entry) => visible.get(entry.id))
        if (current) setActive(current.id)
      },
      { rootMargin: "-120px 0px -62% 0px" }
    )
    for (const entry of entries) {
      const element = document.getElementById(entry.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [entries])

  if (entries.length < 2) return null
  return (
    <nav aria-label="On this page" className="docs-toc">
      <p className="mb-3 flex items-center gap-2 text-[13px] font-medium text-desk-ink">
        <IconAlignLeft className="size-4 text-desk-ink-3" stroke={1.75} />
        On this page
      </p>
      <ul className="space-y-0.5">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a
              href={`#${entry.id}`}
              aria-current={active === entry.id ? "location" : undefined}
              className={cn(
                "block py-1 text-[13px] leading-snug transition-colors",
                entry.depth === 3 && "pl-3.5",
                active === entry.id ? "font-medium text-brand-700 dark:text-brand-300" : "text-desk-ink-3 hover:text-desk-ink"
              )}
            >
              {entry.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
