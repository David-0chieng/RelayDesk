import "server-only"

import Link from "next/link"

import { FieldList } from "@/components/docs/api-fields"
import { TabbedCode } from "@/components/docs/code-client"
import { InlineMarkdown } from "@/components/docs/markdown"
import { MdCode } from "@/components/docs/md-code"
import { MethodBadge } from "@/components/docs/method-badge"
import { endpoints, errorCodes, schemas, webhookEnvelope, webhookEvents } from "@/lib/docs/api/spec"
import type { Endpoint } from "@/lib/docs/api/types"
import { displayPath, fillPath } from "@/lib/docs/api/fields"
import { highlight } from "@/lib/docs/highlight"
import { requestSamples } from "@/lib/docs/samples"
import { apiBaseUrl } from "@/lib/docs/urls"

/**
 * Blocks in the docs' Markdown that come from the API description (lib/docs/api/spec.ts), so guides
 * never restate a field list or an example by hand:
 *
 *   :::object Conversation              the object's fields and an example
 *   :::endpoints conversations          a resource's endpoints
 *   :::events                           every webhook event
 *   :::envelope / :::envelope headers   a webhook delivery's body or headers
 *   :::error-codes                      every error code
 *   :::request conversations.create     the example request in every language
 *   :::response conversations.get 200   an example response
 */
export async function ApiBlock({ kind, args }: { kind: string; args: string }) {
  switch (kind) {
    case "object":
      return <ObjectBlock name={args} />
    case "endpoints":
      return <EndpointsBlock resource={args} />
    case "events":
      return <EventsBlock />
    case "envelope":
      return args === "headers" ? (
        <FieldList fields={webhookEnvelope.headers} schemas={schemas} anchor="delivery-header" location="header" className="not-prose" />
      ) : (
        <FieldList fields={webhookEnvelope.fields} schemas={schemas} anchor="delivery" className="not-prose" />
      )
    case "error-codes":
      return <ErrorCodesBlock />
    case "request":
      return <RequestBlock endpoint={endpointById(args)} />
    case "response": {
      const [id, status] = args.split(/\s+/)
      return <ResponseBlock endpoint={endpointById(id)} status={status ? Number(status) : undefined} />
    }
    default:
      throw new Error(`Docs Markdown: there's no :::${kind} block. See content/README.md for the ones that exist.`)
  }
}

export function endpointById(id: string): Endpoint {
  const endpoint = endpoints.find((item) => item.id === id)
  if (!endpoint) throw new Error(`Docs Markdown: there's no endpoint "${id}" in lib/docs/api/spec.ts.`)
  return endpoint
}

/** "ConversationSummary" → "Conversation summary". */
export const schemaLabel = (name: string) => name.replace(/(?<=[a-z])([A-Z])/g, (letter) => ` ${letter.toLowerCase()}`)

async function ObjectBlock({ name }: { name: string }) {
  const schema = schemas[name]
  if (!schema) throw new Error(`Docs Markdown: there's no "${name}" schema in lib/docs/api/spec.ts.`)
  const label = schemaLabel(name)
  return (
    <div className="docs-object not-prose">
      <div className="docs-object-head">
        <span>The {label.toLowerCase()} object</span>
        <span className="docs-chip">{schema.fields.length} fields</span>
      </div>
      <FieldList fields={schema.fields} schemas={schemas} anchor={name.toLowerCase()} />
      <MdCode code={JSON.stringify(schema.example, null, 2)} info={{ lang: "json", title: `${label} example`, lineNumbers: false, highlight: new Set() }} />
    </div>
  )
}

function EndpointsBlock({ resource }: { resource: string }) {
  const list = endpoints.filter((endpoint) => endpoint.resource === resource)
  if (!list.length) throw new Error(`Docs Markdown: no endpoints for the "${resource}" resource.`)
  return (
    <nav className="docs-endpoints not-prose" aria-label="Endpoints">
      <div className="docs-endpoints-head">Endpoints</div>
      {list.map((endpoint) => (
        <Link key={endpoint.id} href={endpoint.href}>
          <MethodBadge method={endpoint.method} size="sm" />
          <code>{displayPath(endpoint.path)}</code>
          <span className="docs-endpoints-title">{endpoint.title}</span>
        </Link>
      ))}
    </nav>
  )
}

function EventsBlock() {
  return (
    <div className="docs-table not-prose">
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>Sent when</th>
          </tr>
        </thead>
        <tbody>
          {webhookEvents.map((event) => (
            <tr key={event.name}>
              <td>
                <Link href={event.href} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-400">
                  {event.name}
                </Link>
              </td>
              <td>
                <InlineMarkdown text={event.summary} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ErrorCodesBlock() {
  return (
    <div className="docs-table not-prose">
      <table>
        <thead>
          <tr>
            <th>Status</th>
            <th>Code</th>
            <th>What it means</th>
          </tr>
        </thead>
        <tbody>
          {errorCodes.map((error) => (
            <tr key={error.code} id={`code-${error.code}`}>
              <td className="font-mono text-[13px]">{error.status}</td>
              <td>
                <code>{error.code}</code>
              </td>
              <td>
                <InlineMarkdown text={error.description} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

async function RequestBlock({ endpoint }: { endpoint: Endpoint }) {
  const samples = requestSamples(apiBaseUrl(), {
    method: endpoint.method,
    path: fillPath(endpoint.path, endpoint.sample.pathParams),
    query: endpoint.sample.query,
    body: endpoint.sample.body,
  })
  const tabs = await Promise.all(samples.map(async (sample) => ({ label: sample.label, code: sample.code, html: await highlight(sample.code, sample.lang) })))
  return <TabbedCode tabs={tabs} syncKey="lang" title={endpoint.title} />
}

async function ResponseBlock({ endpoint, status }: { endpoint: Endpoint; status?: number }) {
  const response = status ? endpoint.responses.find((item) => item.status === status) : endpoint.responses[0]
  if (!response) throw new Error(`Docs Markdown: ${endpoint.id} has no ${status} response.`)
  return <MdCode code={JSON.stringify(response.example, null, 2)} info={{ lang: "json", title: `${response.status} · ${response.description}`, lineNumbers: false, highlight: new Set() }} />
}
