import "server-only"

import { CopyButton, TabbedCode } from "@/components/docs/code-client"
import { highlight } from "@/lib/docs/highlight"
import type { CodeInfo } from "@/lib/docs/markdown"
import { cn } from "@/lib/utils"

/** One code block: a title bar when it has a title, line numbers and highlighted lines on request. */
export async function MdCode({ code, info }: { code: string; info: CodeInfo }) {
  const html = await highlight(code, info.lang, { highlight: info.highlight })
  return (
    <div className={cn("docs-code not-prose", info.lineNumbers && "docs-code-lines")}>
      {info.title ? (
        <div className="docs-code-head">
          <span className="docs-code-title">{info.title}</span>
          <CopyButton text={code} />
        </div>
      ) : null}
      <div className="docs-code-body relative">
        {info.title ? null : <CopyButton text={code} label="" className="docs-code-copy" />}
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  )
}

/** Consecutive titled blocks: one tab each, and the choice follows you around the docs. */
export async function MdCodeGroup({ blocks }: { blocks: { code: string; info: CodeInfo }[] }) {
  const tabs = await Promise.all(
    blocks.map(async (block) => ({ label: block.info.title ?? block.info.lang, code: block.code, html: await highlight(block.code, block.info.lang, { highlight: block.info.highlight }) }))
  )
  return <TabbedCode tabs={tabs} syncKey="lang" className={blocks.some((block) => block.info.lineNumbers) ? "docs-code-lines" : undefined} />
}
