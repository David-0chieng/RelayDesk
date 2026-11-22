import "server-only"

import { displayPath } from "./api/fields"
import { endpointProse, eventProse } from "./api/prose"
import { endpoints, webhookEvents } from "./api/spec"
import type { HttpMethod } from "./api/types"
import { markdownPage } from "./content"
import { plainText, prepareMarkdown } from "./markdown"
import { docsEntries } from "./nav"

/** One search result: a page, a heading inside a page, an endpoint or a webhook event. */
export interface SearchEntry {
  title: string
  href: string
  /** Where it is, e.g. ["Docs", "Inbox"] for a page, or ["Macros"] for a heading on that page. */
  crumbs: string[]
  kind: "page" | "heading" | "endpoint" | "event"
  method?: HttpMethod
  /** Words to match beyond the title; also the snippet shown under the result. */
  text: string
}

export function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = []
  for (const entry of docsEntries()) {
    const crumbs = [entry.tab.title, entry.group ?? entry.section]
    const page = markdownPage(entry.href)
    if (page) {
      const prepared = prepareMarkdown(page.body)
      entries.push({ title: page.title, href: page.href, crumbs, kind: "page", text: [page.description, page.keywords, prepared.intro].filter(Boolean).join(" ") })
      for (const section of prepared.sections) {
        entries.push({ title: section.title, href: `${page.href}#${section.id}`, crumbs: [page.title], kind: "heading", text: section.text })
      }
      continue
    }
    const endpoint = endpoints.find((item) => item.href === entry.href)
    if (endpoint) {
      const body = endpoint.body ? ("variants" in endpoint.body ? endpoint.body.variants.flatMap((variant) => variant.fields) : endpoint.body.fields) : []
      const names = [...new Set([...(endpoint.pathParams ?? []), ...(endpoint.query ?? []), ...(endpoint.headers ?? []), ...body].map((field) => field.name))]
      entries.push({
        title: endpoint.title,
        href: endpoint.href,
        crumbs,
        kind: "endpoint",
        method: endpoint.method,
        text: `${endpoint.summary} ${endpoint.method} ${displayPath(endpoint.path)}. Parameters: ${names.join(", ")}. ${plainText(endpoint.description)}`.slice(0, 900),
      })
      const prose = endpointProse(endpoint)
      for (const section of [...prose.description.sections, ...(prose.notes?.sections ?? [])]) {
        entries.push({ title: section.title, href: `${endpoint.href}#${section.id}`, crumbs: [endpoint.title], kind: "heading", text: section.text })
      }
      continue
    }
    const event = webhookEvents.find((item) => item.href === entry.href)
    if (event) {
      entries.push({ title: event.name, href: event.href, crumbs, kind: "event", text: `${event.title}. ${event.summary} Fields: ${event.data.map((field) => field.name).join(", ")}. ${plainText(event.description)}`.slice(0, 900) })
      for (const section of eventProse(event).sections) {
        entries.push({ title: section.title, href: `${event.href}#${section.id}`, crumbs: [event.name], kind: "heading", text: section.text })
      }
    }
  }
  return entries
}
