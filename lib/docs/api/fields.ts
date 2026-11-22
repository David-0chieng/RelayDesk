import type { Endpoint, Field, FieldItems, Response, Schema } from "./types"

/** Schemas by name, as exported from ./spec. Passed in so this module stays light enough for the browser. */
export type SchemaMap = Record<string, Schema>

const MAX_DEPTH = 5

/** The type badge: string<uuid>, enum<string>, object[], integer | null. */
export function typeLabel(field: Field | FieldItems): string {
  let label: string
  if (field.type === "array") {
    const items: FieldItems = "items" in field && field.items ? field.items : { type: "string" }
    label = `${typeLabel(items)}[]`
  } else if (field.enum) {
    label = `enum<${field.type}>`
  } else if (field.format) {
    label = `${field.type}<${field.format}>`
  } else {
    label = field.type
  }
  return "nullable" in field && field.nullable ? `${label} | null` : label
}

/** An object's (or an array of objects') properties, following named schemas. */
export function childFields(field: Field | FieldItems, schemas: SchemaMap): Field[] | null {
  if (field.type === "array") {
    const items = "items" in field ? field.items : undefined
    return items ? childFields(items, schemas) : null
  }
  if (field.type !== "object") return null
  if (field.fields?.length) return field.fields
  if (field.ref) return schemas[field.ref]?.fields ?? null
  return null
}

/** The same fields with every `ref` copied in, so the browser can render them without the schemas. */
export function resolveFields(fields: Field[], schemas: SchemaMap, depth = 0): Field[] {
  return fields.map((field) => {
    if (depth >= MAX_DEPTH) return field
    if (field.type === "array" && field.items) {
      const children = childFields(field.items, schemas)
      return children ? { ...field, items: { ...field.items, ref: undefined, fields: resolveFields(children, schemas, depth + 1) } } : field
    }
    const children = childFields(field, schemas)
    return children ? { ...field, ref: undefined, fields: resolveFields(children, schemas, depth + 1) } : field
  })
}

/** A response body's fields: the schema itself, or the list wrapper around it. */
export function responseFields(response: Response, schemas: SchemaMap): Field[] {
  const schema = response.schema ? schemas[response.schema] : undefined
  if (!response.list) return schema?.fields ?? []
  const items: Field = {
    name: "items",
    type: "array",
    required: true,
    description: response.list === "cursor" ? "This batch, oldest first." : "This page of results.",
    items: { type: "object", ref: response.schema },
  }
  if (response.list === "cursor") {
    return [items, { name: "hasMore", type: "boolean", required: true, description: "Whether there are older ones. Pass the first item's `id` as `before` to get them." }]
  }
  return [
    items,
    { name: "total", type: "integer", required: true, description: "How many match across every page." },
    { name: "page", type: "integer", required: true, description: "This page's number, starting at 1." },
    { name: "pageSize", type: "integer", required: true, description: "How many results a full page holds." },
  ]
}

/** Where the API lives on the site; endpoint paths in the spec are relative to it. */
export const API_PREFIX = "/api/v1"

/** The path as shown to people and in OpenAPI: from the host, so the workspace call is "/api/v1", not "" or "/". */
export const displayPath = (path: string) => `${API_PREFIX}${path}`

/** "/conversations/{id}" with the example's values filled in. */
export const fillPath = (path: string, values: Record<string, string | number> = {}) =>
  path.replace(/\{(\w+)\}/g, (match, name: string) => (values[name] === undefined || values[name] === "" ? match : encodeURIComponent(String(values[name]))))

/** The request body's shapes, one per tab; a plain body is a single unnamed shape. */
export function bodyVariants(endpoint: Endpoint) {
  if (!endpoint.body) return []
  if ("variants" in endpoint.body) return endpoint.body.variants
  return [{ title: "", description: "", fields: endpoint.body.fields, example: endpoint.body.example }]
}

/** "Required range: 1 <= x <= 100" and friends, as OpenAPI tools phrase them. */
export function constraintsOf(field: Field) {
  const out: { label: string; value: string }[] = []
  if (field.minimum !== undefined || field.maximum !== undefined) {
    const value =
      field.minimum !== undefined && field.maximum !== undefined
        ? `${field.minimum} <= x <= ${field.maximum}`
        : field.minimum !== undefined
          ? `x >= ${field.minimum}`
          : `x <= ${field.maximum}`
    out.push({ label: "Required range", value })
  }
  if (field.minLength !== undefined || field.maxLength !== undefined) {
    const value =
      field.minLength !== undefined && field.maxLength !== undefined
        ? `${field.minLength} - ${field.maxLength}`
        : field.minLength !== undefined
          ? `>= ${field.minLength}`
          : `<= ${field.maxLength}`
    out.push({ label: "Required string length", value })
  }
  return out
}
