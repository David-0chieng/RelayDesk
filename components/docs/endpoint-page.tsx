import "server-only"

import type { ReactNode } from "react"

import { FieldList } from "@/components/docs/api-fields"
import { RequestCard, ResponseCard, ResponseSwitch, VariantTabs } from "@/components/docs/endpoint-client"
import { InlineMarkdown, MarkdownFragment } from "@/components/docs/markdown"
import { MethodBadge } from "@/components/docs/method-badge"
import { PageFooter, PageHeader } from "@/components/docs/page-parts"
import { TryIt, type TryItEndpoint } from "@/components/docs/try-it"
import { API_PREFIX, bodyVariants, fillPath, resolveFields, responseFields } from "@/lib/docs/api/fields"
import { endpointProse, eventProse } from "@/lib/docs/api/prose"
import { endpoints, resources, schemas, webhookEnvelope, webhookEvents } from "@/lib/docs/api/spec"
import type { Endpoint, Field, WebhookEvent } from "@/lib/docs/api/types"
import { highlight } from "@/lib/docs/highlight"
import { slugify } from "@/lib/docs/markdown"
import { requestSamples, type SampleRequest } from "@/lib/docs/samples"
import { apiBaseUrl } from "@/lib/docs/urls"

const RESOURCE_LABELS = { conversations: "Conversations", contacts: "Customers" } as const

/** "Conversations: Read & write", as the API keys screen words it. */
export function permissionLabel(endpoint: Endpoint) {
  const { resource, access } = endpoint.permission
  if (!resource) return null
  return `${RESOURCE_LABELS[resource]}: ${access === "write" ? "Read & write" : "Read"}`
}

function authorizationField(endpoint: Endpoint): Field {
  const permission = permissionLabel(endpoint)
  return {
    name: "Authorization",
    type: "string",
    required: true,
    description: `Your API key as a bearer token: \`Bearer rdk_…\`. ${permission ? `The key needs **${permission}** access.` : "Any active key works, whatever its permissions."}`,
  }
}

export const sampleRequestOf = (endpoint: Endpoint): SampleRequest => ({
  method: endpoint.method,
  path: fillPath(endpoint.path, endpoint.sample.pathParams),
  query: endpoint.sample.query,
  body: endpoint.sample.body,
})

const json = (value: unknown) => JSON.stringify(value, null, 2)

/** Everything Try it needs, with named schemas copied in so the browser doesn't need the whole spec. */
function tryItData(endpoint: Endpoint): TryItEndpoint {
  return {
    id: endpoint.id,
    href: endpoint.href,
    title: endpoint.title,
    summary: endpoint.summary,
    method: endpoint.method,
    path: endpoint.path,
    permission: permissionLabel(endpoint),
    pathParams: endpoint.pathParams ?? [],
    query: endpoint.query ?? [],
    headers: endpoint.headers ?? [],
    variants: bodyVariants(endpoint).map((variant) => ({ ...variant, fields: resolveFields(variant.fields, schemas) })),
    sample: endpoint.sample,
    responses: endpoint.responses.map((response) => ({ status: response.status, description: response.description, example: response.example })),
  }
}

export function ApiSection({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="docs-api-section" aria-labelledby={id}>
      <div className="docs-api-section-head">
        <h2 id={id} className="docs-api-section-title">
          <a href={`#${id}`} className="docs-anchor">
            {title}
          </a>
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

const contentType = <span className="font-mono text-[12px] text-desk-ink-3">application/json</span>

export async function EndpointPage({ endpoint }: { endpoint: Endpoint }) {
  const resource = resources.find((item) => item.id === endpoint.resource)
  const [requestTabs, responseTabs] = await Promise.all([
    Promise.all(requestSamples(apiBaseUrl(), sampleRequestOf(endpoint)).map(async (sample) => ({ label: sample.label, code: sample.code, html: await highlight(sample.code, sample.lang) }))),
    Promise.all(
      endpoint.responses.map(async (response) => {
        const code = json(response.example)
        return { label: String(response.status), status: response.status, description: response.description, code, html: await highlight(code, "json") }
      })
    ),
  ])
  const variants = bodyVariants(endpoint)
  const prose = endpointProse(endpoint)
  const switcher = endpoints.map((item) => ({ href: item.href, title: item.title, method: item.method, group: resources.find((entry) => entry.id === item.resource)?.title ?? "" }))

  return (
    <div className="docs-endpoint grid gap-x-10 px-5 pt-8 pb-12 sm:px-8 lg:px-12 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)] 2xl:gap-x-12">
      <div className="min-w-0">
        <PageHeader href={endpoint.href} title={endpoint.title} eyebrow={resource?.title} description={<InlineMarkdown text={endpoint.summary} />} />
        <div className="docs-endpoint-bar">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[9px] border border-desk-line bg-desk-surface px-2 py-1.5">
            <MethodBadge method={endpoint.method} size="md" />
            <code className="docs-endpoint-path truncate" title={`${apiBaseUrl()}${endpoint.path}`}>
              <span className="docs-endpoint-prefix">{API_PREFIX}</span>
              {endpoint.path.split(/(\{\w+\})/).map((part, index) => (part.startsWith("{") ? <span key={index}>{part}</span> : part))}
            </code>
          </div>
          <TryIt endpoint={tryItData(endpoint)} endpoints={switcher} baseUrl={apiBaseUrl()} />
        </div>
        {endpoint.description ? <MarkdownFragment prepared={prose.description} className="mt-6" /> : null}
      </div>

      <aside aria-label="Examples" className="mt-8 min-w-0 space-y-5 self-start xl:sticky xl:top-[136px] xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-2">
        <RequestCard title={endpoint.title} tabs={requestTabs} />
        <ResponseCard tabs={responseTabs} />
      </aside>

      <div className="min-w-0">
        <ApiSection id="authorizations" title="Authorizations">
          <FieldList fields={[authorizationField(endpoint)]} schemas={schemas} anchor="auth" location="header" />
        </ApiSection>
        {endpoint.pathParams?.length ? (
          <ApiSection id="path-parameters" title="Path parameters">
            <FieldList fields={endpoint.pathParams} schemas={schemas} anchor="path" location="path" />
          </ApiSection>
        ) : null}
        {endpoint.query?.length ? (
          <ApiSection id="query-parameters" title="Query parameters">
            <FieldList fields={endpoint.query} schemas={schemas} anchor="query" location="query" />
          </ApiSection>
        ) : null}
        {endpoint.headers?.length ? (
          <ApiSection id="headers" title="Headers">
            <FieldList fields={endpoint.headers} schemas={schemas} anchor="header" location="header" />
          </ApiSection>
        ) : null}
        {variants.length ? (
          <ApiSection id="body" title="Body" aside={contentType}>
            {variants.length > 1 ? (
              <VariantTabs titles={variants.map((variant) => variant.title)}>
                {variants.map((variant) => (
                  <div key={variant.title}>
                    {variant.description ? (
                      <p className="docs-api-lead">
                        <InlineMarkdown text={variant.description} />
                      </p>
                    ) : null}
                    <FieldList fields={variant.fields} schemas={schemas} anchor={`body.${slugify(variant.title)}`} />
                  </div>
                ))}
              </VariantTabs>
            ) : (
              <FieldList fields={variants[0].fields} schemas={schemas} anchor="body" />
            )}
          </ApiSection>
        ) : null}
        <ResponseSwitch statuses={endpoint.responses.map((response) => ({ status: response.status, description: response.description }))}>
          {endpoint.responses.map((response) => (
            <div key={response.status}>
              <p className="docs-api-lead">{response.description}</p>
              <FieldList fields={responseFields(response, schemas)} schemas={schemas} anchor={`response-${response.status}`} />
            </div>
          ))}
        </ResponseSwitch>
        {endpoint.errors?.length ? (
          <ApiSection id="errors" title="Errors">
            <div className="docs-table docs-errors">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Code</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {endpoint.errors.map((error, index) => (
                    <tr key={index}>
                      <td className="font-mono text-[13px] whitespace-nowrap">{error.status}</td>
                      <td className="whitespace-nowrap">
                        <code>{error.code}</code>
                      </td>
                      <td>
                        <InlineMarkdown text={error.when} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="docs-api-lead mt-3">
              <InlineMarkdown text="Any endpoint can also return the [common errors](/docs/api/errors): `invalid_api_key` and the other `401`s, `insufficient_permissions`, `rate_limited` and `internal_error`." />
            </p>
          </ApiSection>
        ) : null}
        {prose.notes ? <MarkdownFragment prepared={prose.notes} className="mt-12" /> : null}
        <PageFooter href={endpoint.href} />
      </div>
    </div>
  )
}

/** One webhook event: when it's sent, what `data` holds, and an example delivery. */
export async function EventPage({ event }: { event: WebhookEvent }) {
  const delivery = json({ ...webhookEnvelope.example, event: event.name, data: event.example })
  const html = await highlight(delivery, "json")
  const others = webhookEvents.filter((item) => item.name !== event.name)
  const envelopeFields = webhookEnvelope.fields.map((field) => (field.name === "data" ? { ...field, fields: event.data, ref: undefined } : field))
  return (
    <div className="docs-endpoint grid gap-x-10 px-5 pt-8 pb-12 sm:px-8 lg:px-12 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,380px)] xl:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)] 2xl:gap-x-12">
      <div className="min-w-0">
        <PageHeader href={event.href} title={event.name} eyebrow="Webhook events" description={<InlineMarkdown text={event.summary} />} />
        <div className="docs-endpoint-bar">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[9px] border border-desk-line bg-desk-surface px-2 py-1.5">
            <MethodBadge method="POST" size="md" />
            <code className="docs-endpoint-path truncate">
              <span>{"{your endpoint}"}</span>
            </code>
          </div>
        </div>
        <MarkdownFragment prepared={eventProse(event)} className="mt-6" />
      </div>

      <aside aria-label="Example delivery" className="mt-8 min-w-0 self-start xl:sticky xl:top-[136px] xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-2">
        <ResponseCard tabs={[{ label: "Example delivery", status: 200, description: `An example ${event.name} delivery`, code: delivery, html }]} />
      </aside>

      <div className="min-w-0">
        <ApiSection id="headers" title="Headers">
          <FieldList fields={webhookEnvelope.headers.map((header) => (header.name === "X-RelayDesk-Event" ? { ...header, example: event.name } : header))} schemas={schemas} anchor="header" location="header" />
        </ApiSection>
        <ApiSection id="payload" title="Payload" aside={contentType}>
          <FieldList fields={envelopeFields} schemas={schemas} anchor="payload" />
        </ApiSection>
        <ApiSection id="other-events" title="Other events">
          <ul className="docs-event-list">
            {others.map((item) => (
              <li key={item.name}>
                <a href={item.href}>
                  <code>{item.name}</code>
                </a>
                <span>
                  <InlineMarkdown text={item.summary} />
                </span>
              </li>
            ))}
          </ul>
        </ApiSection>
        <PageFooter href={event.href} />
      </div>
    </div>
  )
}
