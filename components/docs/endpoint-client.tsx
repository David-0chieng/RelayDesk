"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { IconBrandGolang, IconBrandJavascript, IconBrandPhp, IconBrandPython, IconCheck, IconCoffee, IconDiamond, IconSelector, IconTerminal2 } from "@tabler/icons-react"

import { CopyButton, useTabChoice, type RenderedTab } from "@/components/docs/code-client"
import { cn } from "@/lib/utils"

const LANGUAGE_ICONS: Record<string, typeof IconTerminal2> = {
  cURL: IconTerminal2,
  Python: IconBrandPython,
  JavaScript: IconBrandJavascript,
  PHP: IconBrandPhp,
  Go: IconBrandGolang,
  Java: IconCoffee,
  Ruby: IconDiamond,
}

export function LanguageIcon({ language, className }: { language: string; className?: string }) {
  const Icon = LANGUAGE_ICONS[language] ?? IconTerminal2
  return <Icon className={cn("size-3.5 shrink-0", className)} stroke={1.75} aria-hidden />
}

/** A small listbox: the button shows the choice, the menu lists the rest. Closes on Escape and outside clicks. */
export function Picker({
  label,
  value,
  options,
  onChange,
  renderOption,
  align = "end",
  className,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
  renderOption?: (value: string) => ReactNode
  align?: "start" | "end"
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => !root.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener("pointerdown", onPointer)
    list.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus()
    return () => document.removeEventListener("pointerdown", onPointer)
  }, [open])

  const move = (event: React.KeyboardEvent) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus()
    } else if (event.key === "Escape") {
      event.preventDefault()
      setOpen(false)
      root.current?.querySelector("button")?.focus()
    } else if (event.key === "Tab") {
      setOpen(false)
    }
  }

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${value}`}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-desk-ink-2 transition-colors hover:bg-desk-line/70 hover:text-desk-ink aria-expanded:bg-desk-line/70"
      >
        {renderOption ? renderOption(value) : value}
        <IconSelector className="size-3.5 text-desk-ink-3" stroke={1.75} />
      </button>
      {open ? (
        <ul
          ref={list}
          role="listbox"
          aria-label={label}
          onKeyDown={move}
          className={cn(
            "absolute top-full z-30 mt-1 min-w-[168px] rounded-lg border border-desk-line bg-desk-surface p-1 shadow-[0_12px_32px_-12px_rgba(14,18,34,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.7)]",
            align === "end" ? "right-0" : "left-0"
          )}
        >
          {options.map((option) => (
            <li
              key={option}
              role="option"
              tabIndex={-1}
              aria-selected={option === value}
              onClick={() => {
                onChange(option)
                setOpen(false)
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return
                event.preventDefault()
                onChange(option)
                setOpen(false)
                root.current?.querySelector("button")?.focus()
              }}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-desk-ink-2 outline-none hover:bg-desk-subtle hover:text-desk-ink focus:bg-desk-subtle focus:text-desk-ink aria-selected:font-medium aria-selected:text-desk-ink"
            >
              <span className="flex flex-1 items-center gap-2">{renderOption ? renderOption(option) : option}</span>
              {option === value ? <IconCheck className="size-3.5 text-brand-600 dark:text-brand-400" /> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

const languageOption = (language: string) => (
  <span className="inline-flex items-center gap-1.5">
    <LanguageIcon language={language} />
    {language}
  </span>
)

/** The request in every language. The choice is shared with every code group on the site. */
export function RequestCard({ title, tabs, className }: { title: string; tabs: RenderedTab[]; className?: string }) {
  const active = useTabChoice(tabs, "lang")
  return (
    <section aria-label={`${title}: request example`} className={cn("docs-code docs-example", className)}>
      <div className="docs-example-head">
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-desk-ink-2">{title}</span>
        <Picker label="Language" value={active.tab.label} options={tabs.map((tab) => tab.label)} onChange={active.choose} renderOption={languageOption} />
        <CopyButton text={active.tab.code} label="" />
      </div>
      <div className="docs-code-body docs-example-body" dangerouslySetInnerHTML={{ __html: active.tab.html }} />
    </section>
  )
}

export interface ResponseTab extends RenderedTab {
  status: number
  description: string
}

/** Example responses, one tab per status code. */
export function ResponseCard({ tabs, className }: { tabs: ResponseTab[]; className?: string }) {
  const [current, setCurrent] = useState(0)
  const tab = tabs[current] ?? tabs[0]
  if (!tab) return null
  return (
    <section aria-label="Response examples" className={cn("docs-code docs-example", className)}>
      <div className="docs-example-head pl-1">
        <div role="tablist" aria-label="Status code" className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto">
          {tabs.map((item, index) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={index === current}
              title={item.description}
              onClick={() => setCurrent(index)}
              className={cn(
                "relative shrink-0 px-2 py-2.5 text-[12.5px] transition-colors",
                /^\d+$/.test(item.label) && "font-mono",
                index === current
                  ? cn("font-semibold after:absolute after:inset-x-1.5 after:-bottom-px after:h-0.5 after:rounded-full", item.status < 400 ? "text-emerald-700 after:bg-emerald-500 dark:text-emerald-400" : "text-red-700 after:bg-red-500 dark:text-red-400")
                  : "text-desk-ink-3 hover:text-desk-ink"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <CopyButton text={tab.code} label="" />
      </div>
      <div className="docs-code-body docs-example-body" role="tabpanel" aria-label={`${tab.status} ${tab.description}`} dangerouslySetInnerHTML={{ __html: tab.html }} />
    </section>
  )
}

/** The Response section's status dropdown: shows the body for the chosen status. */
export function ResponseSwitch({ statuses, children }: { statuses: { status: number; description: string }[]; children: ReactNode[] }) {
  const [current, setCurrent] = useState(0)
  const labels = statuses.map((item) => String(item.status))
  return (
    <section className="docs-api-section" aria-labelledby="response">
      <div className="docs-api-section-head">
        <h2 id="response" className="docs-api-section-title">
          <a href="#response" className="docs-anchor">
            Response
          </a>
        </h2>
        <div className="flex items-center gap-3">
          {statuses.length > 1 ? (
            <Picker
              label="Status code"
              value={labels[current]}
              options={labels}
              onChange={(value) => setCurrent(labels.indexOf(value))}
              renderOption={(value) => <span className="font-mono">{value}</span>}
            />
          ) : (
            <span className="font-mono text-[12.5px] text-desk-ink-3">{labels[0]}</span>
          )}
          <span className="font-mono text-[12px] text-desk-ink-3">application/json</span>
        </div>
      </div>
      {children[current]}
    </section>
  )
}

/** Tabs above the body fields when an endpoint accepts more than one shape. */
export function VariantTabs({ titles, children }: { titles: string[]; children: ReactNode[] }) {
  const [current, setCurrent] = useState(0)
  return (
    <div>
      <div role="tablist" aria-label="Request body" className="mb-2 flex flex-wrap gap-1.5">
        {titles.map((title, index) => (
          <button
            key={title}
            type="button"
            role="tab"
            aria-selected={index === current}
            onClick={() => setCurrent(index)}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-lg border px-3 text-[13px] font-medium transition-colors",
              index === current ? "border-brand-500/50 bg-brand-50 text-desk-ink dark:bg-brand-500/10" : "border-desk-line text-desk-ink-3 hover:text-desk-ink"
            )}
          >
            {title}
          </button>
        ))}
      </div>
      <div role="tabpanel">{children[current]}</div>
    </div>
  )
}
