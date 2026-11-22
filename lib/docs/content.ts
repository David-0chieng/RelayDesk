import "server-only"

import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { apiBaseUrl, siteUrl, widgetScriptUrl } from "./urls"
import { fillVariables, splitFrontmatter, type Frontmatter } from "./markdown"

/** A hand-written page: content/docs/<path>.md, served at /docs/<path>. */
export interface MarkdownPage extends Frontmatter {
  href: string
  /** Relative to the repository, for error messages. */
  file: string
  /** The Markdown after the frontmatter, with this deployment's addresses filled in. */
  body: string
}

const ROOT = path.join(process.cwd(), "content", "docs")

function hrefFor(relative: string) {
  const trimmed = relative.replace(/\\/g, "/").replace(/\.md$/, "").replace(/(^|\/)index$/, "")
  return trimmed ? `/docs/${trimmed}` : "/docs"
}

function walk(directory: string, prefix = ""): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith("_") || entry.name.startsWith(".")) return []
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) return walk(path.join(directory, entry.name), relative)
    return entry.name.endsWith(".md") ? [relative] : []
  })
}

function load(): Map<string, MarkdownPage> {
  const variables = { BASE_URL: siteUrl(), API_URL: apiBaseUrl(), WIDGET_URL: widgetScriptUrl() }
  const pages = new Map<string, MarkdownPage>()
  for (const relative of walk(ROOT)) {
    const file = `content/docs/${relative}`
    // Windows checkouts and editors may save CRLF; the parser expects \n.
    const { meta, body } = splitFrontmatter(readFileSync(path.join(ROOT, relative), "utf8").replace(/\r\n?/g, "\n"), file)
    const href = hrefFor(relative)
    if (pages.has(href)) throw new Error(`${file}: ${href} is already used by ${pages.get(href)!.file}`)
    pages.set(href, { ...meta, href, file, body: fillVariables(body, variables) })
  }
  return pages
}

let cache: { pages: Map<string, MarkdownPage>; signature: string; checkedAt: number } | null = null

/** Every file's name, size and modification time: cheap to read, and it changes whenever a page does. */
const signature = () =>
  walk(ROOT)
    .map((relative) => {
      const stat = statSync(path.join(ROOT, relative))
      return `${relative}:${stat.size}:${stat.mtimeMs}`
    })
    .join("|")

/**
 * Every hand-written page. Read once in production. In development, files are read again when one of
 * them changes, so edits show up on the next reload; a render asks many times, so it checks at most twice a second.
 */
export function markdownPages(): Map<string, MarkdownPage> {
  if (process.env.NODE_ENV === "production") {
    cache ??= { pages: load(), signature: "", checkedAt: 0 }
    return cache.pages
  }
  const now = Date.now()
  if (cache && now - cache.checkedAt < 500) return cache.pages
  const current = signature()
  if (!cache || cache.signature !== current) cache = { pages: load(), signature: current, checkedAt: now }
  else cache.checkedAt = now
  return cache.pages
}

export const markdownPage = (href: string) => markdownPages().get(href) ?? null
