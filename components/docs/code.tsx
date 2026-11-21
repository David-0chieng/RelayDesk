import { highlight, type CodeLang } from "@/lib/docs/highlight"
import { requestSamples, type SampleRequest } from "@/lib/docs/samples"
import { apiBaseUrl } from "@/lib/docs/urls"
import { cn } from "@/lib/utils"

import { CopyButton, TabbedCode } from "./code-client"

/** Trims the blank lines template literals leave at either end. */
const tidy = (code: string) => code.replace(/^\s*\n/, "").replace(/\s+$/, "")

export async function CodeBlock({ code, lang = "text", title, className }: { code: string; lang?: CodeLang; title?: string; className?: string }) {
  const text = tidy(code)
  const html = await highlight(text, lang)
  return (
    <div className={cn("docs-code not-prose group/code", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--code-line)] py-1 pr-1.5 pl-3.5">
          <span className="truncate font-mono text-[12px] text-desk-ink-3">{title}</span>
          <CopyButton text={text} />
        </div>
      ) : null}
      <div className="relative">
        {title ? null : (
          <CopyButton
            text={text}
            className="absolute top-2 right-2 z-[1] bg-[var(--code-bg)] opacity-0 group-hover/code:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          />
        )}
        <div className="docs-code-body" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  )
}

export interface CodeTab {
  label: string
  lang: CodeLang
  code: string
}

/**
 * Tabs of code. Blocks with the same `syncKey` switch together and remember the choice, so
 * someone who picks Python sees Python everywhere; pass null for tabs that stand alone.
 */
export async function CodeTabs({ tabs, syncKey = "lang", title }: { tabs: CodeTab[]; syncKey?: string | null; title?: string }) {
  const rendered = await Promise.all(
    tabs.map(async (tab) => {
      const code = tidy(tab.code)
      return { label: tab.label, code, html: await highlight(code, tab.lang) }
    })
  )
  return <TabbedCode tabs={rendered} syncKey={syncKey} title={title} />
}

/** One API call in cURL, Node.js, Python, PHP and Ruby. */
export function RequestExample({ request, title }: { request: SampleRequest; title?: string }) {
  return <CodeTabs tabs={requestSamples(apiBaseUrl(), request)} title={title} />
}

/** A JSON body, pretty-printed. */
export function JsonExample({ value, title = "Response" }: { value: unknown; title?: string }) {
  return <CodeBlock code={JSON.stringify(value, null, 2)} lang="json" title={title} />
}
