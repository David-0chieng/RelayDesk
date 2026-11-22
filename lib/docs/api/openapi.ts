import { displayPath, responseFields } from "./fields"
import { endpoints, errorCodes, resources, schemas, webhookEnvelope, webhookEvents } from "./spec"
import type { Endpoint, Field, FieldItems } from "./types"

/**
 * The public API as an OpenAPI 3.1 document, generated from the same description as the reference
 * pages, so code generators, Postman and AI tools see exactly what the docs say.
 */

type JsonSchema = Record<string, unknown>

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })

function withNull(schema: JsonSchema, nullable: boolean | undefined): JsonSchema {
  if (!nullable) return schema
  if (typeof schema.type === "string") return { ...schema, type: [schema.type, "null"], ...(Array.isArray(schema.enum) ? { enum: [...schema.enum, null] } : {}) }
  return { anyOf: [schema, { type: "null" }] }
}

function itemsSchema(items: FieldItems): JsonSchema {
  if (items.ref) return ref(items.ref)
  if (items.type === "object" && items.fields) return objectSchema(items.fields)
  return { type: items.type, ...(items.format ? { format: items.format } : {}), ...(items.enum ? { enum: [...items.enum] } : {}) }
}

export function fieldSchema(field: Field): JsonSchema {
  let schema: JsonSchema
  if (field.ref) {
    schema = ref(field.ref)
  } else if (field.type === "object") {
    schema = field.fields ? objectSchema(field.fields) : { type: "object", ...(field.additionalProperties ? { additionalProperties: { type: field.additionalProperties } } : {}) }
  } else if (field.type === "array") {
    schema = { type: "array", items: field.items ? itemsSchema(field.items) : {} }
  } else {
    schema = { type: field.type }
    if (field.format) schema.format = field.format
    if (field.enum) schema.enum = [...field.enum]
  }
  if (field.minimum !== undefined) schema.minimum = field.minimum
  if (field.maximum !== undefined) schema.maximum = field.maximum
  if (field.minLength !== undefined) schema.minLength = field.minLength
  if (field.maxLength !== undefined) schema.maxLength = field.maxLength
  schema = withNull(schema, field.nullable)
  // $ref can't have siblings in some tools; wrap it so the description survives.
  if ("$ref" in schema) schema = { allOf: [schema] }
  schema.description = field.description
  if (field.default !== undefined) schema.default = field.default
  if (field.example !== undefined) schema.examples = [field.example]
  return schema
}

function objectSchema(fields: Field[]): JsonSchema {
  const required = fields.filter((field) => field.required).map((field) => field.name)
  return {
    type: "object",
    properties: Object.fromEntries(fields.map((field) => [field.name, fieldSchema(field)])),
    ...(required.length ? { required } : {}),
  }
}

const parameter = (field: Field, location: "path" | "query" | "header") => ({
  name: field.name,
  in: location,
  required: location === "path" ? true : Boolean(field.required),
  description: field.description,
  schema: fieldSchema({ ...field, description: field.description }),
  ...(field.example !== undefined ? { example: field.example } : {}),
})

const RATE_HEADERS = {
  "Request-Id": { description: "This request's ID. Quote it when you ask for help.", schema: { type: "string" } },
  "X-RateLimit-Limit": { description: "Requests this key may make per minute.", schema: { type: "integer" } },
  "X-RateLimit-Remaining": { description: "Requests left in the current minute.", schema: { type: "integer" } },
  "X-RateLimit-Reset": { description: "When the minute ends, in Unix seconds.", schema: { type: "integer" } },
}

export function operation(endpoint: Endpoint) {
  const resource = resources.find((item) => item.id === endpoint.resource)
  const body = endpoint.body
  const requestBody = body
    ? "variants" in body
      ? {
          required: true,
          content: {
            "application/json": {
              schema: { oneOf: body.variants.map((variant) => ({ title: variant.title, description: variant.description, ...objectSchema(variant.fields) })) },
              examples: Object.fromEntries(body.variants.map((variant, index) => [`variant${index + 1}`, { summary: variant.title, value: variant.example }])),
            },
          },
        }
      : { required: true, content: { "application/json": { schema: objectSchema(body.fields), example: body.example } } }
    : undefined
  return {
    operationId: endpoint.id.replace(/\.(\w)/g, (_, letter: string) => letter.toUpperCase()),
    summary: endpoint.title,
    description: `${endpoint.summary}\n\n${endpoint.description}`.trim(),
    tags: resource ? [resource.title] : [],
    externalDocs: { url: endpoint.href },
    parameters: [
      ...(endpoint.pathParams ?? []).map((field) => parameter(field, "path")),
      ...(endpoint.query ?? []).map((field) => parameter(field, "query")),
      ...(endpoint.headers ?? []).map((field) => parameter(field, "header")),
    ],
    ...(requestBody ? { requestBody } : {}),
    responses: Object.fromEntries(
      endpoint.responses.map((response) => [
        String(response.status),
        {
          description: response.description,
          headers: response.status < 400 ? RATE_HEADERS : { "Request-Id": RATE_HEADERS["Request-Id"] },
          content: {
            "application/json": {
              schema: response.list ? objectSchema(responseFields(response, schemas)) : response.schema ? ref(response.schema) : {},
              example: response.example,
            },
          },
        },
      ])
    ),
    security: [{ apiKey: [] }],
    ...(endpoint.permission.resource ? { "x-relaydesk-permission": `${endpoint.permission.resource}:${endpoint.permission.access}` } : {}),
  }
}

/** A named schema as an OpenAPI component. */
export function componentSchema(name: string): JsonSchema {
  const schema = schemas[name]
  return { description: schema.description, ...objectSchema(schema.fields), example: schema.example }
}

/** The named schemas `value` refers to, and the ones those refer to. */
export function referencedSchemas(value: unknown): string[] {
  const found = new Set<string>()
  const queue = [JSON.stringify(value)]
  while (queue.length) {
    for (const [, name] of queue.pop()!.matchAll(/#\/components\/schemas\/(\w+)/g)) {
      if (found.has(name) || !schemas[name]) continue
      found.add(name)
      queue.push(JSON.stringify(componentSchema(name)))
    }
  }
  return [...found].sort()
}

export const SECURITY_SCHEME = { type: "http", scheme: "bearer", description: "An API key from Settings → API & webhooks, sent as `Authorization: Bearer rdk_…`." }

/** Absolute URLs for the docs links inside the document. */
export function absolute<T>(value: T, siteUrl: string): T {
  return JSON.parse(JSON.stringify(value).replace(/\]\(\/docs/g, `](${siteUrl}/docs`).replace(/"url":"\/docs/g, `"url":"${siteUrl}/docs`)) as T
}

export function openApiDocument({ siteUrl }: { siteUrl: string }) {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const endpoint of endpoints) {
    const path = displayPath(endpoint.path)
    paths[path] ??= {}
    paths[path][endpoint.method.toLowerCase()] = operation(endpoint)
  }
  const document = {
    openapi: "3.1.0",
    info: {
      title: "RelayDesk API",
      version: "1.0.0",
      summary: "Conversations, messages and customers in your RelayDesk workspace.",
      description: [
        `The RelayDesk REST API, at ${siteUrl}/api/v1. Send an API key as \`Authorization: Bearer rdk_…\`; admins make keys in Settings → API & webhooks.`,
        `Guides, errors and webhooks are documented at ${siteUrl}/docs/api.`,
        "Error codes: " + errorCodes.map((error) => `\`${error.code}\` (${error.status})`).join(", ") + ".",
      ].join("\n\n"),
    },
    externalDocs: { description: "RelayDesk API reference", url: `${siteUrl}/docs/api` },
    servers: [{ url: siteUrl, description: "This RelayDesk" }],
    security: [{ apiKey: [] }],
    tags: resources.map((resource) => ({ name: resource.title, description: resource.description.split("\n\n")[0], externalDocs: { url: resource.href } })),
    paths,
    webhooks: Object.fromEntries(
      webhookEvents.map((event) => [
        event.name,
        {
          post: {
            operationId: `webhook_${event.name}`,
            summary: event.title,
            description: `${event.summary}\n\n${event.description}`,
            externalDocs: { url: event.href },
            parameters: webhookEnvelope.headers.map((field) => parameter(field, "header")),
            requestBody: {
              required: true,
              content: {
                "application/json": {
                  schema: objectSchema(webhookEnvelope.fields.map((field) => (field.name === "data" ? { ...field, fields: event.data } : field.name === "event" ? { ...field, enum: [event.name] } : field))),
                  example: { ...webhookEnvelope.example, event: event.name, data: event.example },
                },
              },
            },
            responses: { "200": { description: "Answer with any 2xx within 10 seconds to acknowledge the delivery." } },
          },
        },
      ])
    ),
    components: {
      securitySchemes: { apiKey: SECURITY_SCHEME },
      schemas: Object.fromEntries(Object.keys(schemas).map((name) => [name, componentSchema(name)])),
    },
  }
  return absolute(document, siteUrl)
}
