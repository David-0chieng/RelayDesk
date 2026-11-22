import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { EndpointPage, EventPage } from "@/components/docs/endpoint-page"
import { MarkdownArticle } from "@/components/docs/page-parts"
import { endpoints, webhookEvents } from "@/lib/docs/api/spec"
import { markdownPage, markdownPages } from "@/lib/docs/content"

type Params = { slug?: string[] }

const hrefOf = (slug: string[] | undefined) => (slug?.length ? `/docs/${slug.map(decodeURIComponent).join("/")}` : "/docs")

/** Whatever lives at a docs URL: a hand-written page, an endpoint or a webhook event. */
function resolve(href: string) {
  const page = markdownPage(href)
  if (page) return { kind: "markdown" as const, page, title: page.title, description: page.description }
  const endpoint = endpoints.find((item) => item.href === href)
  if (endpoint) return { kind: "endpoint" as const, endpoint, title: endpoint.title, description: endpoint.summary }
  const event = webhookEvents.find((item) => item.href === href)
  if (event) return { kind: "event" as const, event, title: `${event.name} webhook`, description: event.summary }
  return null
}

export function generateStaticParams(): Params[] {
  const hrefs = [...markdownPages().keys(), ...endpoints.map((item) => item.href), ...webhookEvents.map((item) => item.href)]
  return hrefs.map((href) => ({ slug: href === "/docs" ? [] : href.slice("/docs/".length).split("/") }))
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const href = hrefOf((await params).slug)
  const found = resolve(href)
  if (!found) return {}
  return {
    title: href === "/docs" ? { absolute: "RelayDesk Docs" } : found.title,
    description: found.description,
    alternates: { canonical: href, types: { "text/markdown": `${href}.md` } },
    openGraph: { title: found.title, description: found.description, url: href, type: "article" },
  }
}

export default async function DocsPage({ params }: { params: Promise<Params> }) {
  const found = resolve(hrefOf((await params).slug))
  if (!found) notFound()
  if (found.kind === "endpoint") return <EndpointPage endpoint={found.endpoint} />
  if (found.kind === "event") return <EventPage event={found.event} />
  return <MarkdownArticle page={found.page} />
}
