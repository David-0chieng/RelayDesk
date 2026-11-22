import "server-only"

import { bodyVariants, childFields, constraintsOf, displayPath, fillPath, responseFields, typeLabel } from "./api/fields"
import { absolute, componentSchema, operation, referencedSchemas, SECURITY_SCHEME } from "./api/openapi"
import { endpoints, errorCodes, schemas, webhookEnvelope, webhookEvents } from "./api/spec"
import type { Endpoint, Field, WebhookEvent } from "./api/types"
import { markdownPage } from "./content"
import { toPlainMarkdown } from "./markdown"
import { docsEntries, docsNav } from "./nav"
import { requestSample } from "./samples"
import { apiBaseUrl, siteUrl } from "./urls"

/**
 * Every docs page as plain Markdown, for people pasting into AI tools (Copy page, /docs/x.md) and for
 * llms.txt. The format follows openrouter.ai/docs: an index pointer, the title, the description as a
 * quote, then the page with every generated block written out.
 */

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n+/g, " ")
const json = (value: unknown) => JSON.stringify(value, null, 2)
const fence = (code: string, info: string) => `\`\`\`${info}\n${code}\n\`\`\``

/** Nested bullets: name, type, required, description, then allowed values, limits, default and example. */
export function fieldsMarkdown(fields: Field[], depth = 0): string {
  return fields
    .map((field) => {
      const pad = "  ".repeat(depth)
      const facts = [typeLabel(field), field.required ? "required" : "optional"].join(", ")
      const extra: string[] = []
      const values = field.enum ?? (field.type === "array" ? field.items?.enum : undefined)
      if (values?.length) extra.push(`One of: ${values.map((value) => `\`${value}\``).join(", ")}.`)
      for (const constraint of constraintsOf(field)) extra.push(`${constraint.label}: \`${constraint.value}\`.`)
      if (field.default !== undefined) extra.push(`Default: \`${JSON.stringify(field.default)}\`.`)
      if (field.example !== undefined) extra.push(`Example: \`${JSON.stringify(field.example)}\`.`)
      const line = `${pad}- \`${field.name}\` (${facts}): ${field.description.replace(/\n+/g, " ")}${extra.length ? ` ${extra.join(" ")}` : ""}`
      const children = depth < 4 ? childFields(field, schemas) : null
      return children?.length ? `${line}\n${fieldsMarkdown(children, depth + 1)}` : line
    })
    .join("\n")
}

const LLM_LANGUAGES = ["cURL", "Python", "JavaScript"] as const

function requestMarkdown(endpoint: Endpoint) {
  const request = { method: endpoint.method, path: fillPath(endpoint.path, endpoint.sample.pathParams), query: endpoint.sample.query, body: endpoint.sample.body }
  return LLM_LANGUAGES.map((language) => {
    const sample = requestSample(language, apiBaseUrl(), request)
    return fence(sample.code, `${sample.lang} title="${language}"`)
  }).join("\n\n")
}

/** :::object and friends, written out. Containers that are only layout (steps, tabs, cards) return null. */
export function apiBlockMarkdown(kind: string, args: string): string | null {
  switch (kind) {
    case "object": {
      const schema = schemas[args]
      if (!schema) return null
      return `**${args} object**\n\n${fieldsMarkdown(schema.fields)}\n\n${fence(json(schema.example), "json")}\n`
    }
    case "endpoints":
      return [
        "| Method | Path | Operation |",
        "| --- | --- | --- |",
        ...endpoints.filter((endpoint) => endpoint.resource === args).map((endpoint) => `| ${endpoint.method} | \`${displayPath(endpoint.path)}\` | [${endpoint.title}](${endpoint.href}) |`),
        "",
      ].join("\n")
    case "events":
      return ["| Event | Sent when |", "| --- | --- |", ...webhookEvents.map((event) => `| [\`${event.name}\`](${event.href}) | ${cell(event.summary)} |`), ""].join("\n")
    case "envelope":
      return `${fieldsMarkdown(args === "headers" ? webhookEnvelope.headers : webhookEnvelope.fields)}\n`
    case "error-codes":
      return ["| Status | Code | What it means |", "| --- | --- | --- |", ...errorCodes.map((error) => `| ${error.status} | \`${error.code}\` | ${cell(error.description)} |`), ""].join("\n")
    case "request": {
      const endpoint = endpoints.find((item) => item.id === args)
      return endpoint ? `${requestMarkdown(endpoint)}\n` : null
    }
    case "response": {
      const [id, status] = args.split(/\s+/)
      const endpoint = endpoints.find((item) => item.id === id)
      const response = status ? endpoint?.responses.find((item) => item.status === Number(status)) : endpoint?.responses[0]
      return response ? `${fence(json(response.example), `json title="${response.status} ${response.description}"`)}\n` : null
    }
    default:
      return null
  }
}

function permissionText(endpoint: Endpoint) {
  const { resource, access } = endpoint.permission
  if (!resource) return "Any active API key works."
  return `The key needs ${resource === "contacts" ? "Customers" : "Conversations"}: ${access === "write" ? "Read & write" : "Read"} access.`
}

/** The OpenAPI operation with the schemas it refers to, like openrouter.ai's endpoint pages. */
function openApiFragment(endpoint: Endpoint) {
  const op = operation(endpoint)
  return absolute(
    {
      openapi: "3.1.0",
      info: { title: "RelayDesk API", version: "1.0.0" },
      servers: [{ url: siteUrl() }],
      security: [{ apiKey: [] }],
      paths: { [displayPath(endpoint.path)]: { [endpoint.method.toLowerCase()]: op } },
      components: {
        securitySchemes: { apiKey: SECURITY_SCHEME },
        schemas: Object.fromEntries(referencedSchemas(op).map((name) => [name, componentSchema(name)])),
      },
    },
    siteUrl()
  )
}

function endpointBody(endpoint: Endpoint) {
  const parts = [endpoint.description, "## Request", `\`${endpoint.method} ${apiBaseUrl()}${endpoint.path}\``, `Send your API key as \`Authorization: Bearer rdk_…\`. ${permissionText(endpoint)}`]
  if (endpoint.pathParams?.length) parts.push("### Path parameters", fieldsMarkdown(endpoint.pathParams))
  if (endpoint.query?.length) parts.push("### Query parameters", fieldsMarkdown(endpoint.query))
  if (endpoint.headers?.length) parts.push("### Headers", fieldsMarkdown(endpoint.headers))
  const variants = bodyVariants(endpoint)
  if (variants.length === 1) parts.push("### Body (application/json)", fieldsMarkdown(variants[0].fields))
  if (variants.length > 1) {
    parts.push("### Body (application/json)", `Send one of ${variants.length} shapes.`)
    for (const variant of variants) parts.push(`#### ${variant.title}`, variant.description, fieldsMarkdown(variant.fields))
  }
  parts.push("### Example request", requestMarkdown(endpoint), "## Response")
  for (const response of endpoint.responses) {
    const fields = responseFields(response, schemas)
    parts.push(`### ${response.status}: ${response.description}`, ...(fields.length ? [fieldsMarkdown(fields)] : []), fence(json(response.example), "json"))
  }
  if (endpoint.errors?.length) {
    parts.push("## Errors", ["| Status | Code | When |", "| --- | --- | --- |", ...endpoint.errors.map((error) => `| ${error.status} | \`${error.code}\` | ${cell(error.when)} |`)].join("\n"))
    parts.push("Any endpoint can also return the [common errors](/docs/api/errors).")
  }
  if (endpoint.notes) parts.push(endpoint.notes)
  parts.push("## OpenAPI", fence(json(openApiFragment(endpoint)), `json title="openapi.json ${endpoint.method.toLowerCase()} ${displayPath(endpoint.path)}"`))
  return parts.filter(Boolean).join("\n\n")
}

function eventBody(event: WebhookEvent) {
  const payload = webhookEnvelope.fields.map((field) => (field.name === "data" ? { ...field, ref: undefined, fields: event.data } : field))
  return [
    event.description,
    "## Headers",
    fieldsMarkdown(webhookEnvelope.headers),
    "## Payload",
    fieldsMarkdown(payload),
    "## Example delivery",
    fence(json({ ...webhookEnvelope.example, event: event.name, data: event.example }), "json"),
    "To check a delivery really came from RelayDesk, see [Verify signatures](/docs/webhooks/signatures).",
  ].join("\n\n")
}

/** Title, description and body of whatever lives at a docs URL. */
export function pageSource(href: string): { title: string; description: string; body: string } | null {
  const page = markdownPage(href)
  if (page) return { title: page.title, description: page.description, body: toPlainMarkdown(page.body, apiBlockMarkdown) }
  const endpoint = endpoints.find((item) => item.href === href)
  if (endpoint) return { title: endpoint.title, description: endpoint.summary, body: endpointBody(endpoint) }
  const event = webhookEvents.find((item) => item.href === href)
  if (event) return { title: event.name, description: event.summary, body: eventBody(event) }
  return null
}

/** Links in the docs are relative; outside the site they need the full address. */
const absoluteLinks = (markdown: string) => markdown.replace(/\]\(\/(?!\/)/g, `](${siteUrl()}/`)

export function pageMarkdown(href: string) {
  const source = pageSource(href)
  if (!source) return null
  return absoluteLinks(
    [
      "> ## Documentation index",
      `> Fetch the complete documentation index at: ${siteUrl()}/llms.txt`,
      "> Use this file to discover all available pages before exploring further.",
      "",
      `# ${source.title}`,
      "",
      `> ${source.description}`,
      "",
      source.body,
      "",
    ].join("\n")
  )
}

/** llms.txt (llmstxt.org): what RelayDesk is, then every page as a link to its Markdown copy. */
export function llmsIndex() {
  const site = siteUrl()
  const describe = (href: string) => pageSource(href)?.description ?? ""
  const link = (title: string, href: string) => {
    const description = describe(href)
    return `- [${title}](${site}${href}.md)${description ? `: ${description}` : ""}`
  }
  const lines = [
    "# RelayDesk | Documentation",
    "",
    "> RelayDesk is a shared inbox for customer support: website chat, email, WhatsApp, Instagram and Facebook Messenger in one place, with automation, reports, a help center, a REST API and webhooks.",
    "",
    `- REST API base URL: ${apiBaseUrl()} (send an API key as \`Authorization: Bearer rdk_…\`)`,
    `- OpenAPI 3.1 description: ${site}/openapi.json`,
    `- Every page in one file: ${site}/llms-full.txt`,
    `- Website chat script: ${site}/widget.js`,
    "",
  ]
  for (const tab of docsNav()) {
    lines.push(`## ${tab.title}`, "")
    for (const section of tab.sections) {
      lines.push(`### ${section.title}`, "")
      for (const item of section.items) {
        if (item.kind === "link") lines.push(link(item.title, item.href))
        else {
          lines.push("", `#### ${item.title}`, "")
          for (const child of item.items) lines.push(link(child.title, child.href))
        }
      }
      lines.push("")
    }
  }
  return absoluteLinks(lines.join("\n").replace(/\n{3,}/g, "\n\n"))
}

/** llms-full.txt: every page's Markdown, in sidebar order. */
export function llmsFull() {
  const site = siteUrl()
  const pages = docsEntries().flatMap((entry) => {
    const source = pageSource(entry.href)
    return source ? [`# ${source.title}\nSource: ${site}${entry.href}\n\n${source.description}\n\n${source.body}`] : []
  })
  return absoluteLinks(`${pages.join("\n\n---\n\n")}\n`)
}
