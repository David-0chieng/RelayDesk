/**
 * The shape of the API reference data in ./spec.ts. One description of the public API drives the
 * endpoint pages, the OpenAPI document, the Markdown copies for AI tools, search and the
 * request samples, so they can't disagree. No server-only imports: Try it uses this in the browser.
 */

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE"

export type FieldType = "string" | "integer" | "number" | "boolean" | "object" | "array"

/** A property, a parameter or a nested field. Descriptions are inline Markdown. */
export interface Field {
  name: string
  type: FieldType
  description: string
  /** Shown in the type badge, e.g. string<uuid>; also used for OpenAPI. */
  format?: "uuid" | "email" | "date-time" | "uri" | "phone"
  nullable?: boolean
  required?: boolean
  enum?: readonly (string | number)[]
  default?: string | number | boolean | null
  example?: unknown
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  /** Arrays: what each item is. */
  items?: FieldItems
  /** Objects: their properties (shown as child attributes). */
  fields?: Field[]
  /** Objects or array items that are a named schema from `schemas`. */
  ref?: string
  /** Objects with arbitrary keys, e.g. custom attributes: the type of each value. */
  additionalProperties?: FieldType
}

export interface FieldItems {
  type: FieldType
  format?: Field["format"]
  enum?: readonly (string | number)[]
  ref?: string
  fields?: Field[]
}

/** A named object the API returns, like a conversation or a customer. */
export interface Schema {
  name: string
  /** Inline Markdown. */
  description: string
  fields: Field[]
  example: Record<string, unknown>
}

export interface Permission {
  /** null: every key can call it (workspace details). */
  resource: "conversations" | "contacts" | null
  access: "read" | "write"
}

export interface BodyVariant {
  /** Shown as a tab above the fields, e.g. "Outgoing message". */
  title: string
  /** Inline Markdown: when to use this shape. */
  description: string
  fields: Field[]
  /** Sample body for this variant. */
  example: Record<string, unknown>
}

export interface Response {
  status: number
  /** One line, e.g. "The conversation". */
  description: string
  /** A schema name, or "Error"/"ValidationError" for error bodies. */
  schema?: string
  /** For list responses: wraps items of `schema` in { items, total, page, pageSize } or the cursor shape. */
  list?: "page" | "cursor"
  example: unknown
}

export interface EndpointError {
  status: number
  code: string
  /** When it happens, e.g. "There's no conversation with that number or ID." */
  when: string
}

export interface Endpoint {
  /** Stable key, e.g. "conversations.list". */
  id: string
  /** Page URL, e.g. "/docs/api/conversations/list". */
  href: string
  /** Resource key, matching a `resources` entry. */
  resource: string
  /** Operation name, e.g. "List conversations". */
  title: string
  method: HttpMethod
  /** After the base URL, with {braces} for path parameters, e.g. "/conversations/{id}". */
  path: string
  /** One sentence for the sidebar, search and meta description. */
  summary: string
  /** Markdown shown under the title. */
  description: string
  permission: Permission
  pathParams?: Field[]
  query?: Field[]
  /** Extra request headers, e.g. Idempotency-Key. Authorization is implied. */
  headers?: Field[]
  /** JSON body: either one set of fields, or several shapes to choose from. */
  body?: { fields: Field[]; example: Record<string, unknown> } | { variants: BodyVariant[] }
  /** Success first, then the errors worth showing as examples. */
  responses: Response[]
  /** Errors specific to this endpoint (the common ones are on the Errors page). */
  errors?: EndpointError[]
  /** The example request the code samples and Try it start from. */
  sample: { pathParams?: Record<string, string>; query?: Record<string, string | number>; body?: Record<string, unknown> }
  /** Extra Markdown sections at the end of the page (### headings allowed). */
  notes?: string
}

export interface Resource {
  /** Key used by endpoints, e.g. "conversations". */
  id: string
  /** Sidebar group title, e.g. "Conversations". */
  title: string
  /** The resource's overview page, e.g. "/docs/api/conversations". */
  href: string
  /** Markdown for the overview page, above the object. */
  description: string
  /** The main object's schema name, e.g. "Conversation". */
  object: string
}

export interface WebhookEvent {
  /** As sent in X-RelayDesk-Event, e.g. "conversation_created". */
  name: string
  /** Page URL, e.g. "/docs/webhooks/events/conversation-created". */
  href: string
  /** e.g. "Conversation created". */
  title: string
  /** One sentence: what happened. */
  summary: string
  /** Markdown: exactly when it's sent, and when it isn't. */
  description: string
  /** The `data` object's fields. */
  data: Field[]
  /** The `data` object of an example delivery. */
  example: Record<string, unknown>
}
