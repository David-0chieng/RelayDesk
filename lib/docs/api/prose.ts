import "server-only"

import { createSlugger, prepareMarkdown } from "../markdown"
import type { Endpoint, WebhookEvent } from "./types"

/** Ids the endpoint and event pages use for their own sections; headings in the prose can't take them. */
const ENDPOINT_SECTIONS = ["authorizations", "path-parameters", "query-parameters", "headers", "body", "response", "errors"]
const EVENT_SECTIONS = ["headers", "payload", "other-events"]

/** An endpoint's description and notes, with the heading ids the page and search both use. */
export function endpointProse(endpoint: Endpoint) {
  const slug = createSlugger(ENDPOINT_SECTIONS)
  return { description: prepareMarkdown(endpoint.description, { slug }), notes: endpoint.notes ? prepareMarkdown(endpoint.notes, { slug }) : null }
}

export const eventProse = (event: WebhookEvent) => prepareMarkdown(event.description, { slug: createSlugger(EVENT_SECTIONS) })
