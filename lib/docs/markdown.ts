import "server-only"

import { Lexer, Marked, type Token, type TokenizerExtension, type Tokens } from "marked"

type WithId = { id?: string }

/**
 * The docs' Markdown dialect: GitHub-flavoured Markdown plus
 *
 *   > [!NOTE] / [!TIP] / [!WARNING] / [!CAUTION] / [!IMPORTANT]   callouts
 *   ```python title="Python" lines {2,4-5}                       titled code; consecutive titled blocks become tabs
 *   :::steps / :::cards cols=3 / :::accordion Title / :::tabs    containers (nest with a longer fence, e.g. ::::)
 *   :::object Conversation / :::endpoints conversations / ...    blocks generated from the API description
 *   [[Ctrl]]+[[K]]                                               keyboard keys
 *   ## Heading {#custom-id}                                      heading ids
 *   {{BASE_URL}} {{API_URL}} {{WIDGET_URL}}                       this deployment's addresses
 *
 * See content/README.md for the full guide.
 */

export interface ContainerToken {
  type: "container"
  raw: string
  kind: string
  /** Everything after the kind on the opening line, e.g. an accordion's title or "cols=3". */
  args: string
  tokens: Token[]
}

export interface KbdToken {
  type: "kbd"
  raw: string
  text: string
}

const containerExtension: TokenizerExtension = {
  name: "container",
  level: "block",
  start(src) {
    return src.match(/^:{3,}[ \t]*[a-z]/m)?.index
  },
  tokenizer(src) {
    // The body is optional and lazy (`??`), so an empty block (`:::object X` then `:::`) closes at once
    // instead of running on to the next closing fence further down the page.
    const match = /^(:{3,})[ \t]*([a-z][a-z-]*)[ \t]*([^\n]*)\n(?:([\s\S]*?)\n)??\1[ \t]*(?:\n+|$)/.exec(src)
    if (!match) return undefined
    const token: ContainerToken = { type: "container", raw: match[0], kind: match[2], args: match[3].trim(), tokens: [] }
    this.lexer.blockTokens(match[4] ?? "", token.tokens)
    return token as unknown as Tokens.Generic
  },
}

const kbdExtension: TokenizerExtension = {
  name: "kbd",
  level: "inline",
  start(src) {
    return src.indexOf("[[")
  },
  tokenizer(src) {
    const match = /^\[\[([^\]\n]{1,24})\]\]/.exec(src)
    if (!match) return undefined
    return { type: "kbd", raw: match[0], text: match[1] }
  },
}

const markdown = new Marked({ gfm: true, breaks: false })
markdown.use({ extensions: [containerExtension, kbdExtension] })

export const lex = (source: string) => markdown.lexer(source)
export const lexInline = (source: string) => new Lexer({ ...markdown.defaults, gfm: true }).inlineTokens(source)

/* ───────── Frontmatter and variables ───────── */

export interface Frontmatter {
  title: string
  description: string
  /** Extra words people might search for. */
  keywords?: string
  /** Sidebar title when it should be shorter than the page title. */
  sidebarTitle?: string
}

export function splitFrontmatter(file: string, path: string): { meta: Frontmatter; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(file)
  if (!match) throw new Error(`${path}: missing frontmatter (title and description)`)
  const meta: Record<string, string> = {}
  for (const line of match[1].split("\n")) {
    const pair = /^([A-Za-z]+):\s*(.*)$/.exec(line)
    if (pair) meta[pair[1]] = pair[2].trim().replace(/^"(.*)"$/, "$1")
  }
  if (!meta.title || !meta.description) throw new Error(`${path}: frontmatter needs a title and a description`)
  return { meta: meta as unknown as Frontmatter, body: file.slice(match[0].length) }
}

export interface DocsVariables {
  BASE_URL: string
  API_URL: string
  WIDGET_URL: string
}

export const fillVariables = (text: string, variables: DocsVariables) =>
  text.replace(/\{\{(BASE_URL|API_URL|WIDGET_URL)\}\}/g, (_, name: keyof DocsVariables) => variables[name])

/* ───────── Headings ───────── */

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[`*_~[\]()]/g, "")
      .replace(/&[a-z]+;/g, "")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section"
  )
}

export type Slugger = (text: string) => string

/** Unique ids within one page. `reserved` are ids the page already uses for something else. */
export function createSlugger(reserved: Iterable<string> = []): Slugger {
  const seen = new Map<string, number>([...reserved].map((id) => [id, 1]))
  return (text: string) => {
    const base = slugify(text)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return count ? `${base}-${count}` : base
  }
}

/** "Retries {#retry-schedule}" → { text: "Retries", id: "retry-schedule" }. */
export function headingParts(text: string) {
  const match = /^(.*?)\s*\{#([a-z0-9-]+)\}\s*$/.exec(text)
  return match ? { text: match[1], id: match[2] } : { text, id: null }
}

/** Plain text of inline Markdown, for ids, search and the table of contents. Code keeps its underscores. */
export function plainText(text: string) {
  return text
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split(/(`[^`]*`)/)
    .map((part, index) => (index % 2 ? part.slice(1, -1) : part.replace(/[*~`]/g, "").replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
}

/* ───────── Code fences ───────── */

export interface CodeInfo {
  lang: string
  title: string | null
  lineNumbers: boolean
  highlight: Set<number>
}

/** `python title="Python" lines {2,4-5}` → its parts. */
export function parseCodeInfo(info: string | undefined): CodeInfo {
  const text = (info ?? "").trim()
  const lang = /^[^\s{]+/.exec(text)?.[0] ?? "text"
  const title = /title="([^"]*)"/.exec(text)?.[1] ?? null
  const lineNumbers = /(?:^|\s)lines(?:\s|$)/.test(text.replace(/title="[^"]*"/, ""))
  const highlight = new Set<number>()
  const ranges = /\{([\d,\s-]+)\}/.exec(text)?.[1]
  for (const part of ranges?.split(",") ?? []) {
    const [from, to] = part.trim().split("-").map(Number)
    if (!from) continue
    for (let line = from; line <= (to || from); line++) highlight.add(line)
  }
  return { lang, title, lineNumbers, highlight }
}

/* ───────── Callouts ───────── */

export const CALLOUT_KINDS = ["NOTE", "TIP", "WARNING", "CAUTION", "IMPORTANT"] as const
export type CalloutKind = (typeof CALLOUT_KINDS)[number]

/** A blockquote starting with [!NOTE] etc. → its kind and the Markdown after the marker. */
export function calloutOf(token: Tokens.Blockquote): { kind: CalloutKind; body: string } | null {
  const match = /^\[!(NOTE|TIP|WARNING|CAUTION|IMPORTANT)\][ \t]*\n?([\s\S]*)$/.exec(token.text.trim())
  return match ? { kind: match[1] as CalloutKind, body: match[2] } : null
}

/* ───────── Plain Markdown for AI tools and .md copies ───────── */

/**
 * The page as standard Markdown: containers flattened, keys as code, custom heading ids and card
 * icons removed. Generated blocks (:::object and friends) are expanded by `expand`.
 */
export function toPlainMarkdown(body: string, expand: (kind: string, args: string) => string | null) {
  const out: string[] = []
  const lines = body.split("\n")
  let inFence: string | null = null
  for (const line of lines) {
    const fence = /^(\s*)(`{3,}|~{3,})/.exec(line)
    if (fence) {
      if (!inFence) inFence = fence[2]
      else if (line.trim().startsWith(inFence)) inFence = null
      out.push(line)
      continue
    }
    if (inFence) {
      out.push(line)
      continue
    }
    const open = /^:{3,}[ \t]*([a-z][a-z-]*)[ \t]*(.*)$/.exec(line)
    if (open) {
      const [, kind, args] = open
      const generated = expand(kind, args.trim())
      if (generated !== null) out.push(generated)
      else if (kind === "accordion") out.push(`**${args.trim()}**`, "")
      continue
    }
    if (/^:{3,}[ \t]*$/.test(line)) continue
    out.push(
      line
        .replace(/^(#{1,6} .*?)\s*\{#[a-z0-9-]+\}\s*$/, "$1")
        .replace(/^(\s*[-*] )icon:[a-z0-9-]+ /, "$1")
        .replace(/\[\[([^\]\n]{1,24})\]\]/g, "`$1`")
    )
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}

/* ───────── Prepared pages: tokens with heading ids, table of contents, search sections ───────── */

export interface TocEntry {
  id: string
  text: string
  depth: 2 | 3
}

/** A heading (or FAQ question) and the text under it, for search. */
export interface SearchSection {
  id: string
  title: string
  text: string
}

export interface PreparedMarkdown {
  tokens: Token[]
  toc: TocEntry[]
  sections: SearchSection[]
  /** Text before the first heading. */
  intro: string
}

const SECTION_TEXT = 700

/** Plain text of a block, for search. Code is left out: it's noise in results. */
function textOf(token: Token): string {
  switch (token.type) {
    case "code":
    case "space":
    case "html":
    case "hr":
      return ""
    case "container":
      return (token as unknown as ContainerToken).tokens.map(textOf).join(" ")
    case "list":
      return (token as Tokens.List).items.map((item) => item.tokens.map(textOf).join(" ")).join(" ")
    case "table": {
      const table = token as Tokens.Table
      return [...table.header, ...table.rows.flat()].map((cell) => plainText(cell.text)).join(" ")
    }
    case "blockquote":
      return plainText((token as Tokens.Blockquote).text.replace(/^\[![A-Z]+\]/, ""))
    default:
      return "text" in token && typeof token.text === "string" ? plainText(token.text) : ""
  }
}

/**
 * Lexes a page and gives every heading an id; the table of contents and search use the same ids. Pass
 * `slug` to share ids with other Markdown on the same page (an endpoint's description and notes).
 */
export function prepareMarkdown(body: string, options: { slug?: Slugger } = {}): PreparedMarkdown {
  const tokens = lex(body)
  const slug = options.slug ?? createSlugger()
  const toc: TocEntry[] = []
  const sections: SearchSection[] = []
  let intro = ""
  let current: SearchSection | null = null
  const add = (text: string) => {
    if (!text) return
    if (current) current.text = `${current.text} ${text}`.trim().slice(0, SECTION_TEXT)
    else intro = `${intro} ${text}`.trim().slice(0, SECTION_TEXT)
  }

  /**
   * `page`: the article itself, and the steps directly in it (their titles are in "On this page").
   * `nested`: inside other blocks; headings get ids and search entries but stay out of the contents.
   * `tabs`: directly inside :::tabs, where each ### heading is a tab's label: no id, no entry of its own.
   */
  const visit = (list: Token[], context: "page" | "nested" | "tabs") => {
    for (const token of list) {
      if (token.type === "heading") {
        const heading = token as Tokens.Heading & WithId
        const parts = headingParts(heading.text)
        if (parts.text !== heading.text) {
          heading.text = parts.text
          heading.tokens = lexInline(parts.text)
        }
        if (context === "tabs" && heading.depth === 3) {
          add(plainText(parts.text))
          continue
        }
        heading.id = parts.id ?? slug(plainText(parts.text))
        if (context === "page" && (heading.depth === 2 || heading.depth === 3)) toc.push({ id: heading.id, text: plainText(parts.text), depth: heading.depth })
        current = { id: heading.id, title: plainText(parts.text), text: "" }
        sections.push(current)
        continue
      }
      if (token.type === "container") {
        const container = token as unknown as ContainerToken & WithId
        if (container.kind === "accordion") {
          container.id = slug(container.args)
          sections.push({ id: container.id, title: container.args, text: container.tokens.map(textOf).join(" ").slice(0, SECTION_TEXT) })
          continue
        }
        // Text after a block belongs to the section the block is in, not to its last heading.
        const outer = current
        visit(container.tokens, container.kind === "tabs" ? "tabs" : container.kind === "steps" && context === "page" ? "page" : "nested")
        current = outer
        continue
      }
      add(textOf(token))
    }
  }
  visit(tokens, "page")
  return { tokens, toc, sections, intro }
}
