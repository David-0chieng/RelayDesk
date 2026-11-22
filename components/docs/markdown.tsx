import "server-only"

import Link from "next/link"
import type { ReactNode } from "react"
import type { Token, Tokens } from "marked"
import { IconAlertOctagon, IconAlertTriangle, IconArrowUpRight, IconBulb, IconExclamationCircle, IconInfoCircle } from "@tabler/icons-react"

import { ApiBlock } from "@/components/docs/api-blocks"
import { ContentTabs } from "@/components/docs/content-tabs"
import { CardIcon } from "@/components/docs/icons"
import { MdCode, MdCodeGroup } from "@/components/docs/md-code"
import { calloutOf, lex, lexInline, parseCodeInfo, plainText, prepareMarkdown, type CalloutKind, type ContainerToken, type KbdToken, type PreparedMarkdown } from "@/lib/docs/markdown"
import { cn } from "@/lib/utils"

type WithId = { id?: string }

export function Markdown({ prepared, className }: { prepared: PreparedMarkdown; className?: string }) {
  return <div className={cn("docs-prose", className)}>{blocks(prepared.tokens, "md")}</div>
}

/** Inline Markdown on its own, e.g. a field description from the API reference. */
export function InlineMarkdown({ text }: { text: string }) {
  return <>{inline(lexInline(text), "i")}</>
}

/** Markdown outside an article, like an endpoint's description. Its headings get ids from `slug`, if given. */
export function MarkdownFragment({ text, prepared, className }: { text?: string; prepared?: PreparedMarkdown; className?: string }) {
  const tokens = prepared?.tokens ?? prepareMarkdown(text ?? "").tokens
  return <div className={cn("docs-fragment", className)}>{blocks(tokens, "f")}</div>
}

/** A heading that links to itself. Headings without an id (inside a callout, say) are plain. */
function Heading({ as: Tag, id, children }: { as: "h2" | "h3" | "h4" | "h5" | "h6"; id?: string; children: ReactNode }) {
  if (!id) return <Tag>{children}</Tag>
  return (
    <Tag id={id}>
      <a href={`#${id}`} className="docs-anchor">
        {children}
      </a>
    </Tag>
  )
}

/* ───────── Blocks ───────── */

const isTitledCode = (token: Token) => token.type === "code" && parseCodeInfo((token as Tokens.Code).lang).title !== null
const isAccordion = (token: Token) => token.type === "container" && (token as unknown as ContainerToken).kind === "accordion"

/** Runs of tokens matching `test`, ignoring blank lines between them; returns the run and where it ended. */
function run(tokens: Token[], start: number, test: (token: Token) => boolean) {
  const items: Token[] = []
  let last = start
  for (let index = start; index < tokens.length; index++) {
    const token = tokens[index]
    if (token.type === "space") continue
    if (!test(token)) break
    items.push(token)
    last = index
  }
  return { items, last }
}

function blocks(tokens: Token[], prefix: string): ReactNode[] {
  const out: ReactNode[] = []
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    const key = `${prefix}.${index}`
    if (token.type === "space" || token.type === "def") continue
    if (isTitledCode(token)) {
      const { items, last } = run(tokens, index, isTitledCode)
      index = last
      const codes = items as Tokens.Code[]
      out.push(
        codes.length > 1 ? (
          <MdCodeGroup key={key} blocks={codes.map((code) => ({ code: code.text, info: parseCodeInfo(code.lang) }))} />
        ) : (
          <MdCode key={key} code={codes[0].text} info={parseCodeInfo(codes[0].lang)} />
        )
      )
      continue
    }
    if (isAccordion(token)) {
      const { items, last } = run(tokens, index, isAccordion)
      index = last
      out.push(<Accordions key={key} items={items as unknown as (ContainerToken & WithId)[]} prefix={key} />)
      continue
    }
    out.push(block(token, key))
  }
  return out
}

function block(token: Token, key: string): ReactNode {
  switch (token.type) {
    case "heading": {
      const heading = token as Tokens.Heading & WithId
      const tag = (["h2", "h2", "h2", "h3", "h4", "h5", "h6"] as const)[heading.depth] ?? "h4"
      return (
        <Heading key={key} as={tag} id={heading.id}>
          {inline(heading.tokens, key)}
        </Heading>
      )
    }
    case "paragraph":
      return <p key={key}>{inline((token as Tokens.Paragraph).tokens, key)}</p>
    case "text": {
      const text = token as Tokens.Text
      return <span key={key}>{text.tokens ? inline(text.tokens, key) : text.text}</span>
    }
    case "list":
      return <List key={key} list={token as Tokens.List} prefix={key} />
    case "blockquote": {
      const quote = token as Tokens.Blockquote
      const callout = calloutOf(quote)
      if (callout) return <Callout key={key} kind={callout.kind}>{blocks(lex(callout.body), key)}</Callout>
      return <blockquote key={key}>{blocks(quote.tokens, key)}</blockquote>
    }
    case "code": {
      const code = token as Tokens.Code
      return <MdCode key={key} code={code.text} info={parseCodeInfo(code.lang)} />
    }
    case "table":
      return <Table key={key} table={token as Tokens.Table} prefix={key} />
    case "hr":
      return <hr key={key} />
    case "container":
      return <Container key={key} token={token as unknown as ContainerToken} prefix={key} />
    case "html":
      // Raw HTML isn't part of the docs' Markdown; the build would rather show nothing than unsafe markup.
      return null
    default:
      return null
  }
}

function List({ list, prefix }: { list: Tokens.List; prefix: string }) {
  const items = list.items.map((item, index) => (
    <li key={`${prefix}.${index}`} className={item.task ? "docs-task" : undefined}>
      {item.task ? <input type="checkbox" checked={Boolean(item.checked)} readOnly disabled className="docs-task-box" /> : null}
      {blocks(item.tokens, `${prefix}.${index}`)}
    </li>
  ))
  if (list.ordered) return <ol start={list.start === "" || list.start === 1 ? undefined : list.start}>{items}</ol>
  return <ul>{items}</ul>
}

function Table({ table, prefix }: { table: Tokens.Table; prefix: string }) {
  const align = (index: number) => table.align[index] ?? undefined
  return (
    <div className="docs-table">
      <table>
        <thead>
          <tr>
            {table.header.map((cell, index) => (
              <th key={index} style={{ textAlign: align(index) }}>
                {inline(cell.tokens, `${prefix}.h${index}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index} style={{ textAlign: align(index) }}>
                  {inline(cell.tokens, `${prefix}.${rowIndex}.${index}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ───────── Callouts ───────── */

const CALLOUTS: Record<CalloutKind, { icon: typeof IconInfoCircle; className: string; label: string }> = {
  NOTE: { icon: IconInfoCircle, label: "Note", className: "docs-callout-note" },
  TIP: { icon: IconBulb, label: "Tip", className: "docs-callout-tip" },
  WARNING: { icon: IconAlertTriangle, label: "Warning", className: "docs-callout-warning" },
  CAUTION: { icon: IconAlertOctagon, label: "Caution", className: "docs-callout-caution" },
  IMPORTANT: { icon: IconExclamationCircle, label: "Important", className: "docs-callout-important" },
}

export function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const { icon: Icon, className, label } = CALLOUTS[kind]
  return (
    <div className={cn("docs-callout", className)} role="note" aria-label={label}>
      <Icon className="docs-callout-icon" stroke={1.75} aria-hidden />
      <div className="docs-callout-body">{children}</div>
    </div>
  )
}

/* ───────── Containers ───────── */

function Container({ token, prefix }: { token: ContainerToken; prefix: string }) {
  switch (token.kind) {
    case "steps":
      return <Steps tokens={token.tokens} prefix={prefix} />
    case "cards":
      return <Cards token={token} />
    case "tabs":
      return <Tabs tokens={token.tokens} prefix={prefix} />
    case "accordion":
      return <Accordions items={[token]} prefix={prefix} />
    default:
      return <ApiBlock kind={token.kind} args={token.args} />
  }
}

/** Splits tokens at each `###` heading: the heading starts a new part. */
function partsByHeading(tokens: Token[]) {
  const parts: { heading: Tokens.Heading & WithId; body: Token[] }[] = []
  for (const token of tokens) {
    if (token.type === "heading" && (token as Tokens.Heading).depth === 3) parts.push({ heading: token as Tokens.Heading & WithId, body: [] })
    else parts.at(-1)?.body.push(token)
  }
  return parts
}

function Steps({ tokens, prefix }: { tokens: Token[]; prefix: string }) {
  return (
    <ol className="docs-steps">
      {partsByHeading(tokens).map((step, index) => (
        <li key={index} className="docs-step">
          <Heading as="h3" id={step.heading.id}>
            {inline(step.heading.tokens, `${prefix}.${index}`)}
          </Heading>
          <div className="docs-step-body">{blocks(step.body, `${prefix}.${index}`)}</div>
        </li>
      ))}
    </ol>
  )
}

function Tabs({ tokens, prefix }: { tokens: Token[]; prefix: string }) {
  const parts = partsByHeading(tokens)
  const labels = parts.map((part) => plainText(part.heading.text))
  return (
    <ContentTabs labels={labels} syncKey={`tabs:${labels.join("|")}`}>
      {parts.map((part, index) => (
        <div key={index} className="docs-tab-panel">
          {blocks(part.body, `${prefix}.${index}`)}
        </div>
      ))}
    </ContentTabs>
  )
}

const CARD = /^(?:icon:([a-z0-9-]+)\s+)?\[([^\]]+)\]\(([^)\s]+)\)\s*(?:[:—–-]\s*)?([\s\S]*)$/

function Cards({ token }: { token: ContainerToken }) {
  const list = token.tokens.find((item) => item.type === "list") as Tokens.List | undefined
  const columns = /cols=(\d)/.exec(token.args)?.[1] === "3" ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
  return (
    <div className={cn("docs-cards grid gap-3", columns)}>
      {list?.items.map((item, index) => {
        const match = CARD.exec(item.text.trim())
        if (!match) return null
        const [, icon, title, href, description] = match
        return (
          <DocLink key={index} href={href} className="docs-card group">
            {icon ? <CardIcon name={icon} /> : null}
            <span className="docs-card-title">{title}</span>
            {description ? <span className="docs-card-text">{inline(lexInline(description.trim()), `card.${index}`)}</span> : null}
          </DocLink>
        )
      })}
    </div>
  )
}

function Accordions({ items, prefix }: { items: (ContainerToken & WithId)[]; prefix: string }) {
  return (
    <div className="docs-accordions">
      {items.map((item, index) => (
        <details key={index} id={item.id} className="docs-accordion">
          <summary>
            <span className="docs-accordion-marker" aria-hidden />
            <span>{inline(lexInline(item.args), `${prefix}.${index}.t`)}</span>
          </summary>
          <div className="docs-accordion-body">{blocks(item.tokens, `${prefix}.${index}`)}</div>
        </details>
      ))}
    </div>
  )
}

/* ───────── Inline ───────── */

/** Long identifiers (DATABASE_URL_UNPOOLED, /api/v1/contacts/{id}) may wrap after _ / or ., never mid-word. */
function breakable(text: string): ReactNode {
  if (text.length < 16) return text
  return text.split(/(?<=[_/.])/).flatMap((part, index) => (index ? [<wbr key={index} />, part] : [part]))
}

function inline(tokens: Token[] | undefined, prefix: string): ReactNode[] {
  return (tokens ?? []).map((token, index) => {
    const key = `${prefix}:${index}`
    switch (token.type) {
      case "text": {
        const text = token as Tokens.Text
        return text.tokens ? <span key={key}>{inline(text.tokens, key)}</span> : text.text
      }
      case "escape":
        return (token as Tokens.Escape).text
      case "strong":
        return <strong key={key}>{inline((token as Tokens.Strong).tokens, key)}</strong>
      case "em":
        return <em key={key}>{inline((token as Tokens.Em).tokens, key)}</em>
      case "del":
        return <del key={key}>{inline((token as Tokens.Del).tokens, key)}</del>
      case "codespan":
        return <code key={key}>{breakable((token as Tokens.Codespan).text)}</code>
      case "br":
        return <br key={key} />
      case "kbd":
        return (
          <kbd key={key} className="docs-kbd">
            {(token as unknown as KbdToken).text}
          </kbd>
        )
      case "link": {
        const link = token as Tokens.Link
        return (
          <DocLink key={key} href={link.href}>
            {inline(link.tokens, key)}
          </DocLink>
        )
      }
      case "image": {
        const image = token as Tokens.Image
        // eslint-disable-next-line @next/next/no-img-element
        return <img key={key} src={image.href} alt={image.text} title={image.title ?? undefined} loading="lazy" className="docs-image" />
      }
      default:
        return null
    }
  })
}

/** Internal links use client-side navigation; outside links open in a new tab. */
export function DocLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (/^https?:\/\//.test(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
        {className ? null : <IconArrowUpRight className="docs-external" aria-label="(opens in a new tab)" />}
      </a>
    )
  }
  if (href.startsWith("#") || href.startsWith("mailto:")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}
