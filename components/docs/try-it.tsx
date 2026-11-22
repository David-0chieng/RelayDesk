"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { IconAlertTriangle, IconChevronDown, IconEye, IconEyeOff, IconLoader2, IconMinus, IconPlayerPlayFilled, IconPlus, IconX } from "@tabler/icons-react"

import { CopyButton, useTabChoice } from "@/components/docs/code-client"
import { LanguageIcon, Picker } from "@/components/docs/endpoint-client"
import { MethodBadge } from "@/components/docs/method-badge"
import { API_PREFIX, fillPath, typeLabel } from "@/lib/docs/api/fields"
import type { BodyVariant, Endpoint, Field, HttpMethod } from "@/lib/docs/api/types"
import { highlightInBrowser, type BrowserLang } from "@/lib/docs/highlight-browser"
import { requestSample, SAMPLE_LANGUAGES, type SampleRequest } from "@/lib/docs/samples"
import { cn } from "@/lib/utils"

/** One endpoint, with named schemas already copied into the body fields. */
export interface TryItEndpoint {
  id: string
  href: string
  title: string
  summary: string
  method: HttpMethod
  path: string
  /** e.g. "Conversations: Read & write"; null when any key works. */
  permission: string | null
  pathParams: Field[]
  query: Field[]
  headers: Field[]
  variants: BodyVariant[]
  sample: Endpoint["sample"]
  responses: { status: number; description: string; example: unknown }[]
}

export interface SwitcherItem {
  href: string
  title: string
  method: HttpMethod
  group: string
}

type Json = Record<string, unknown>

const KEY_STORAGE = "relaydesk-docs:try-it-key"
const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  413: "Content Too Large",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
}
const SHOWN_HEADERS = ["request-id", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "retry-after", "x-relaydesk-required-permission", "content-type"]

/** Set by the endpoint switcher so Try it opens again on the page it navigates to. */
let openOnArrival: string | null = null

export function TryIt({ endpoint, endpoints, baseUrl }: { endpoint: TryItEndpoint; endpoints: SwitcherItem[]; baseUrl: string }) {
  const [open, setOpen] = useState(() => openOnArrival === endpoint.href)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (openOnArrival === endpoint.href) openOnArrival = null
  }, [endpoint.href])

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[9px] bg-brand-500 px-4 text-[14px] font-semibold text-brand-950 transition-colors hover:bg-brand-400 focus-visible:ring-3 focus-visible:ring-brand-400/50 focus-visible:outline-none"
      >
        Try it
        <IconPlayerPlayFilled className="size-3.5" />
      </button>
      {open ? (
        <TryItDialog
          endpoint={endpoint}
          endpoints={endpoints}
          baseUrl={baseUrl}
          onClose={() => {
            setOpen(false)
            button.current?.focus()
          }}
          onSwitch={(href) => {
            openOnArrival = href
          }}
        />
      ) : null}
    </>
  )
}

/* ───────── Helpers ───────── */

/** Inline Markdown in descriptions: `code`, **bold** and [links](/docs/…). */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g).map((part, index) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length > 1) return <code key={index}>{part.slice(1, -1)}</code>
        if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>
        const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
        if (link) {
          return (
            <a key={index} href={link[2]} target={link[2].startsWith("http") ? "_blank" : undefined} rel="noreferrer">
              {link[1]}
            </a>
          )
        }
        return part
      })}
    </>
  )
}

const isEmpty = (value: unknown) => value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length) || (typeof value === "object" && value !== null && !Array.isArray(value) && !Object.keys(value).length)

function setAt(target: Json, path: string[], value: unknown): Json {
  const [head, ...rest] = path
  const next = { ...target }
  if (!rest.length) {
    if (value === undefined) delete next[head]
    else next[head] = value
    return next
  }
  const child = setAt((typeof next[head] === "object" && next[head] && !Array.isArray(next[head]) ? next[head] : {}) as Json, rest, value)
  if (Object.keys(child).length) next[head] = child
  else delete next[head]
  return next
}

function useHighlighted(code: string, lang: BrowserLang) {
  const [html, setHtml] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    highlightInBrowser(code, lang)
      .then((result) => live && setHtml(result))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [code, lang])
  return html
}

function CodeView({ code, lang, className }: { code: string; lang: BrowserLang; className?: string }) {
  const html = useHighlighted(code, lang)
  if (html) return <div className={cn("docs-code-body", className)} dangerouslySetInnerHTML={{ __html: html }} />
  return (
    <div className={cn("docs-code-body", className)}>
      <pre className="shiki">
        <code>{code}</code>
      </pre>
    </div>
  )
}

/* ───────── Form controls ───────── */

const control =
  "h-9 w-full min-w-0 rounded-lg border border-desk-line bg-desk-surface px-3 text-[13.5px] text-desk-ink outline-none placeholder:text-desk-ink-4 focus:border-brand-500/70 focus:ring-3 focus:ring-brand-400/25"

/** Text that becomes something else (a list, JSON) as you type, without fighting the cursor. */
function useParsedText(value: unknown, format: (value: unknown) => string, parse: (text: string) => { value: unknown } | null) {
  const [text, setText] = useState(() => format(value))
  const [invalid, setInvalid] = useState(false)
  const [last, setLast] = useState(value)
  // Someone else changed the value (the JSON tab, another shape): show it.
  if (last !== value) {
    setLast(value)
    const parsed = parse(text)
    if (!parsed || JSON.stringify(parsed.value) !== JSON.stringify(value)) setText(format(value))
  }
  const change = (next: string, commit: (value: unknown) => void) => {
    setText(next)
    const parsed = parse(next)
    setInvalid(!parsed)
    if (parsed) commit(parsed.value)
  }
  return { text, invalid, change }
}

function FieldControl({ field, value, onChange, id }: { field: Field; value: unknown; onChange: (value: unknown) => void; id: string }) {
  const values = field.enum ?? (field.type === "array" ? field.items?.enum : undefined)
  if (field.type !== "array" && values) {
    return (
      <select id={id} className={control} value={value === undefined || value === null ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? undefined : field.type === "integer" ? Number(event.target.value) : event.target.value)}>
        <option value="">{field.required ? "Choose…" : "Not set"}</option>
        {values.map((option) => (
          <option key={String(option)} value={String(option)}>
            {String(option)}
          </option>
        ))}
      </select>
    )
  }
  if (field.type === "boolean") {
    return (
      <select id={id} className={control} value={value === undefined ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value === "true")}>
        <option value="">Not set</option>
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    )
  }
  if (field.type === "integer" || field.type === "number") {
    return (
      <input
        id={id}
        type="number"
        inputMode={field.type === "integer" ? "numeric" : "decimal"}
        min={field.minimum}
        max={field.maximum}
        className={control}
        placeholder={field.default !== undefined ? `Default: ${field.default}` : `Enter ${field.name}`}
        value={typeof value === "number" ? value : ""}
        onChange={(event) => onChange(event.target.value === "" ? undefined : Number(event.target.value))}
      />
    )
  }
  if (field.type === "array" || field.type === "object") {
    const list = field.type === "array" && (!field.items || ["string", "integer", "number"].includes(field.items.type))
    return (
      <TextControl
        id={id}
        value={value}
        multiline={!list}
        placeholder={list ? "Comma-separated, e.g. vip, wholesale" : field.type === "array" ? "[ … ]" : "{ … }"}
        format={(current) => (current === undefined ? "" : list ? (current as unknown[]).join(", ") : JSON.stringify(current, null, 2))}
        parse={(text) => {
          if (!text.trim()) return { value: undefined }
          if (list) {
            const items = text.split(",").map((item) => item.trim()).filter(Boolean)
            return { value: field.items?.type === "integer" || field.items?.type === "number" ? items.map(Number) : items }
          }
          try {
            const parsed: unknown = JSON.parse(text)
            return (field.type === "array") === Array.isArray(parsed) && typeof parsed === "object" && parsed !== null ? { value: parsed } : null
          } catch {
            return null
          }
        }}
        onChange={onChange}
      />
    )
  }
  const long = (field.maxLength ?? 0) > 500 || ["body", "message", "text", "preview"].includes(field.name)
  const type = field.format === "email" ? "email" : field.format === "uri" ? "url" : "text"
  const placeholder = field.format === "date-time" ? "2026-11-21T09:30:00Z" : field.format === "uuid" ? "00000000-0000-0000-0000-000000000000" : `Enter ${field.name}`
  if (long) {
    return <textarea id={id} rows={3} className={cn(control, "h-auto resize-y py-2 leading-relaxed")} placeholder={placeholder} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value)} />
  }
  return <input id={id} type={type} className={control} placeholder={placeholder} value={value === undefined || value === null ? "" : String(value)} onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value)} spellCheck={false} />
}

function TextControl({ id, value, multiline, placeholder, format, parse, onChange }: { id: string; value: unknown; multiline: boolean; placeholder: string; format: (value: unknown) => string; parse: (text: string) => { value: unknown } | null; onChange: (value: unknown) => void }) {
  const state = useParsedText(value, format, parse)
  const className = cn(control, state.invalid && "border-red-500/70 focus:border-red-500/70 focus:ring-red-400/25")
  if (multiline) {
    return (
      <textarea
        id={id}
        rows={4}
        spellCheck={false}
        aria-invalid={state.invalid}
        className={cn(className, "h-auto resize-y py-2 font-mono text-[12.5px] leading-relaxed")}
        placeholder={placeholder}
        value={state.text}
        onChange={(event) => state.change(event.target.value, onChange)}
      />
    )
  }
  return <input id={id} spellCheck={false} aria-invalid={state.invalid} className={className} placeholder={placeholder} value={state.text} onChange={(event) => state.change(event.target.value, onChange)} />
}

function FieldLabel({ field, prefix, htmlFor }: { field: Field; prefix?: string; htmlFor: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-[13px] font-semibold text-desk-ink">
          {prefix ? <span className="font-normal text-desk-ink-3">{prefix}</span> : null}
          {field.name}
        </span>
        <span className="docs-chip">{typeLabel(field)}</span>
        {field.required ? <span className="docs-chip docs-chip-required">required</span> : null}
      </label>
      {field.description ? (
        <p className="docs-try-help mt-1.5 text-[13px] leading-relaxed text-desk-ink-3">
          <Inline text={field.description} />
        </p>
      ) : null}
    </div>
  )
}

/** Rows for some fields; objects with known properties nest their rows. Optional ones can be folded away. */
function FieldRows({ fields, values, onChange, showOptional, idPrefix, prefix = "" }: { fields: Field[]; values: Json; onChange: (path: string[], value: unknown) => void; showOptional: boolean; idPrefix: string; prefix?: string }) {
  return (
    <>
      {fields
        .filter((field) => field.required || showOptional || !isEmpty(values[field.name]))
        .map((field) => {
          const id = `${idPrefix}-${prefix}${field.name}`.replace(/[^A-Za-z0-9_-]+/g, "-")
          if (field.type === "object" && field.fields?.length) {
            const nested = (typeof values[field.name] === "object" && values[field.name] ? values[field.name] : {}) as Json
            return (
              <div key={field.name} className="docs-try-row docs-try-group">
                <FieldLabel field={field} prefix={prefix} htmlFor={`${id}-group`} />
                <div id={`${id}-group`} className="mt-3 border-l border-desk-line pl-4">
                  <FieldRows fields={field.fields} values={nested} onChange={(path, value) => onChange([field.name, ...path], value)} showOptional={showOptional} idPrefix={idPrefix} prefix={`${prefix}${field.name}.`} />
                </div>
              </div>
            )
          }
          return (
            <div key={field.name} className="docs-try-row grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] sm:gap-6">
              <FieldLabel field={field} prefix={prefix} htmlFor={id} />
              <FieldControl id={id} field={field} value={values[field.name]} onChange={(value) => onChange([field.name], value)} />
            </div>
          )
        })}
    </>
  )
}

const countHidden = (fields: Field[], values: Json): number =>
  fields.reduce((total, field) => {
    if (!field.required && isEmpty(values[field.name])) return total + 1
    if (field.type === "object" && field.fields?.length && !isEmpty(values[field.name])) return total + countHidden(field.fields, values[field.name] as Json)
    return total
  }, 0)

function Card({ title, aside, children, footer }: { title: string; aside?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section className="rounded-xl border border-desk-line bg-desk-surface">
      <div className="flex items-center gap-2 px-4 py-2.5">
        <button type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open} className="flex flex-1 items-center gap-2 text-left text-[14px] font-medium text-desk-ink">
          <IconChevronDown className={cn("size-4 text-desk-ink-3 transition-transform", !open && "-rotate-90")} />
          {title}
        </button>
        {aside}
      </div>
      {open ? (
        <>
          <div className="border-t border-desk-line px-4">{children}</div>
          {footer}
        </>
      ) : null}
    </section>
  )
}

function OptionalToggle({ hidden, expanded, onToggle }: { hidden: number; expanded: boolean; onToggle: () => void }) {
  if (!hidden && !expanded) return null
  return (
    <button type="button" onClick={onToggle} className="flex w-full items-center gap-2 border-t border-desk-line px-4 py-2.5 text-left text-[13px] text-desk-ink-2 hover:bg-desk-subtle/60 hover:text-desk-ink">
      {expanded ? <IconMinus className="size-3.5" /> : <IconPlus className="size-3.5" />}
      {expanded ? "Hide optional fields" : `Expand ${hidden} optional field${hidden === 1 ? "" : "s"}`}
    </button>
  )
}

/* ───────── The dialog ───────── */

interface Result {
  status: number
  ms: number
  size: number
  headers: [string, string][]
  body: string
  json: boolean
}

function TryItDialog({ endpoint, endpoints, baseUrl, onClose, onSwitch }: { endpoint: TryItEndpoint; endpoints: SwitcherItem[]; baseUrl: string; onClose: () => void; onSwitch: (href: string) => void }) {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const keyInput = useRef<HTMLInputElement>(null)
  const language = useTabChoice(
    SAMPLE_LANGUAGES.map((label) => ({ label })),
    "lang"
  )

  const [apiKey, setApiKey] = useState(() => {
    try {
      return window.sessionStorage.getItem(KEY_STORAGE) ?? ""
    } catch {
      return ""
    }
  })
  const [revealKey, setRevealKey] = useState(false)
  const [pathValues, setPathValues] = useState<Json>(() => ({ ...endpoint.sample.pathParams }))
  const [queryValues, setQueryValues] = useState<Json>(() => ({ ...endpoint.sample.query }))
  const [headerValues, setHeaderValues] = useState<Json>({})
  const [variant, setVariant] = useState(0)
  const [bodies, setBodies] = useState<Json[]>(() => endpoint.variants.map((item, index) => ({ ...(index === 0 && endpoint.sample.body ? endpoint.sample.body : item.example) })))
  const [mode, setMode] = useState<"form" | "json">("form")
  const [jsonText, setJsonText] = useState("")
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [example, setExample] = useState(0)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = previous
      if (element.open) element.close()
    }
  }, [])

  const fields = endpoint.variants[variant]?.fields ?? []
  const parsedJson = useMemo(() => {
    if (mode !== "json") return null
    try {
      const value: unknown = JSON.parse(jsonText)
      return typeof value === "object" && value !== null && !Array.isArray(value) ? { value: value as Json } : { error: "The body should be a JSON object: { … }" }
    } catch (error) {
      return { error: `The body isn't valid JSON: ${(error as Error).message}` }
    }
  }, [mode, jsonText])
  const body = endpoint.variants.length ? (mode === "json" && parsedJson && "value" in parsedJson ? parsedJson.value : bodies[variant]) : undefined

  const request: SampleRequest = useMemo(() => {
    const query = Object.fromEntries(Object.entries(queryValues).filter(([, value]) => !isEmpty(value)).map(([name, value]) => [name, value as string | number]))
    const headers = Object.fromEntries(Object.entries(headerValues).filter(([, value]) => !isEmpty(value)).map(([name, value]) => [name, String(value)]))
    return {
      method: endpoint.method,
      path: fillPath(endpoint.path, pathValues as Record<string, string>),
      query: Object.keys(query).length ? query : undefined,
      body,
      headers: Object.keys(headers).length ? headers : undefined,
    }
  }, [endpoint.method, endpoint.path, pathValues, queryValues, headerValues, body])
  const sample = requestSample(language.tab.label as (typeof SAMPLE_LANGUAGES)[number], baseUrl, request)

  const allExpanded = ["path", "query", "header", "body"].every((card) => expanded[card])
  const toggleAll = () => setExpanded(allExpanded ? {} : { path: true, query: true, header: true, body: true })

  const switchMode = (next: "form" | "json") => {
    if (next === mode) return
    if (next === "json") {
      setJsonText(JSON.stringify(bodies[variant] ?? {}, null, 2))
      setMode("json")
      return
    }
    if (parsedJson && "error" in parsedJson) {
      setProblem(parsedJson.error ?? null)
      return
    }
    if (parsedJson) setBodies((current) => current.map((item, index) => (index === variant ? parsedJson.value : item)))
    setProblem(null)
    setMode("form")
  }

  async function send() {
    // One request at a time: a held-down Ctrl+Enter must not post the same message twice.
    if (inFlight.current) return
    if (!apiKey.trim()) {
      setProblem("Paste an API key first. Admins can make one in Settings → API & webhooks.")
      keyInput.current?.focus()
      return
    }
    const missing = endpoint.pathParams.find((param) => isEmpty(pathValues[param.name]))
    if (missing) {
      setProblem(`Fill in ${missing.name}: it's part of the URL.`)
      document.getElementById(`try-path-${missing.name}`)?.focus()
      return
    }
    if (parsedJson && "error" in parsedJson) {
      setProblem(parsedJson.error ?? null)
      return
    }
    inFlight.current = true
    setProblem(null)
    setSending(true)
    const started = performance.now()
    try {
      const query = request.query ? `?${new URLSearchParams(Object.entries(request.query).map(([name, value]) => [name, String(value)]))}` : ""
      // Same origin as the docs, so the browser doesn't need CORS; the samples show the full address.
      const response = await fetch(`${API_PREFIX}${request.path}${query}`, {
        method: endpoint.method,
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          ...(request.body ? { "Content-Type": "application/json" } : {}),
          ...request.headers,
        },
        body: request.body ? JSON.stringify(request.body) : undefined,
        credentials: "omit",
        cache: "no-store",
      })
      const text = await response.text()
      let pretty = text
      let isJson = false
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2)
        isJson = true
      } catch {}
      setResult({
        status: response.status,
        ms: Math.round(performance.now() - started),
        size: new Blob([text]).size,
        headers: SHOWN_HEADERS.flatMap((name) => {
          const value = response.headers.get(name)
          return value ? [[name, value] as [string, string]] : []
        }),
        body: pretty,
        json: isJson,
      })
    } catch (error) {
      setProblem(`The request didn't reach RelayDesk: ${(error as Error).message}. Check your connection and try again.`)
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  const close = () => {
    dialog.current?.close()
    onClose()
  }

  const pathParts = endpoint.path.split(/(\{\w+\})/)
  const exampleResponse = endpoint.responses[example] ?? endpoint.responses[0]
  const variantFields = (variantIndex: number) => endpoint.variants[variantIndex]?.fields ?? []

  return (
    <dialog
      ref={dialog}
      aria-label={`Try it: ${endpoint.title}`}
      className="docs-try fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 text-desk-ink backdrop:bg-black/50 backdrop:backdrop-blur-[2px] sm:p-4 lg:p-8"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.repeat) {
          event.preventDefault()
          void send()
        }
      }}
    >
      <div className="mx-auto flex h-full max-w-[1400px] flex-col overflow-hidden bg-desk-canvas shadow-2xl sm:rounded-2xl sm:border sm:border-desk-line">
        {/* Top bar: endpoint, URL, Send */}
        <div className="flex flex-wrap items-center gap-2 border-b border-desk-line bg-desk-surface p-2.5 sm:flex-nowrap sm:p-3">
          <div className="order-1 w-full sm:w-[300px] sm:shrink-0">
            <label className="sr-only" htmlFor="try-endpoint">
              Endpoint
            </label>
            <div className="relative">
              <select
                id="try-endpoint"
                value={endpoint.href}
                onChange={(event) => {
                  onSwitch(event.target.value)
                  router.push(event.target.value)
                }}
                className="h-10 w-full appearance-none rounded-[9px] border border-desk-line bg-desk-surface pr-9 pl-3 text-[13.5px] font-medium text-desk-ink outline-none focus:border-brand-500/70 focus:ring-3 focus:ring-brand-400/25"
              >
                {[...new Set(endpoints.map((item) => item.group))].map((group) => (
                  <optgroup key={group} label={group}>
                    {endpoints
                      .filter((item) => item.group === group)
                      .map((item) => (
                        <option key={item.href} value={item.href}>
                          {`${item.method} · ${item.title}`}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-desk-ink-3" />
            </div>
          </div>
          <div className="order-3 flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[9px] border border-desk-line bg-desk-subtle/50 px-2 sm:order-2" title={`${baseUrl}${request.path}`}>
            <MethodBadge method={endpoint.method} size="md" />
            <code className="truncate font-mono text-[13px] text-desk-ink-2">
              <span className="text-desk-ink-4">{API_PREFIX}</span>
              {pathParts.map((part, index) => {
                if (!part.startsWith("{")) return <span key={index}>{part}</span>
                const value = pathValues[part.slice(1, -1)]
                return (
                  <span key={index} className={cn("font-semibold", isEmpty(value) ? "text-desk-ink-4" : "text-brand-700 dark:text-brand-400")}>
                    {isEmpty(value) ? part : String(value)}
                  </span>
                )
              })}
            </code>
          </div>
          <div className="order-2 ml-auto flex items-center gap-1.5 sm:order-3 sm:ml-0">
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending}
              className="inline-flex h-10 items-center gap-1.5 rounded-[9px] bg-brand-500 px-4 text-[14px] font-semibold text-brand-950 transition-colors hover:bg-brand-400 disabled:opacity-70"
              title="Send (Ctrl+Enter)"
            >
              {sending ? <IconLoader2 className="size-4 animate-spin" /> : null}
              Send
              {sending ? null : <IconPlayerPlayFilled className="size-3.5" />}
            </button>
            <button type="button" onClick={close} className="inline-flex size-10 items-center justify-center rounded-[9px] text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink" aria-label="Close">
              <IconX className="size-5" stroke={1.75} />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] lg:overflow-hidden">
          {/* Inputs */}
          <div className="space-y-3 p-4 sm:p-5 lg:overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[17px] font-semibold text-desk-ink">{endpoint.title}</h2>
                <p className="docs-try-help mt-1 text-[13.5px] leading-relaxed text-desk-ink-3">
                  <Inline text={endpoint.summary} />
                </p>
              </div>
              <button type="button" onClick={toggleAll} className="shrink-0 rounded-lg border border-desk-line bg-desk-surface px-3 py-1.5 text-[13px] font-medium text-desk-ink-2 hover:text-desk-ink">
                {allExpanded ? "Hide optional fields" : "Expand optional fields"}
              </button>
            </div>

            {problem ? (
              <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-50 px-3 py-2 text-[13px] text-red-800 dark:bg-red-500/10 dark:text-red-200">
                <IconAlertTriangle className="mt-px size-4 shrink-0" />
                {problem}
              </p>
            ) : null}

            <Card title="Authorization">
              <div className="docs-try-row grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] sm:gap-6">
                <div className="min-w-0">
                  <label htmlFor="try-key" className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-[13px] font-semibold text-desk-ink">Authorization</span>
                    <span className="docs-chip">string&lt;bearer&gt;</span>
                    <span className="docs-chip docs-chip-required">required</span>
                  </label>
                  <p className="docs-try-help mt-1.5 text-[13px] leading-relaxed text-desk-ink-3">
                    {endpoint.permission ? (
                      <>
                        A key with <strong>{endpoint.permission}</strong> access.{" "}
                      </>
                    ) : (
                      "Any active key. "
                    )}
                    Admins make keys in <a href="/settings/developers">Settings → API &amp; webhooks</a>.
                  </p>
                </div>
                <div>
                  <div className="flex h-9 items-center rounded-lg border border-desk-line bg-desk-surface pl-3 focus-within:border-brand-500/70 focus-within:ring-3 focus-within:ring-brand-400/25">
                    <span className="shrink-0 text-[13.5px] text-desk-ink-3">Bearer</span>
                    <input
                      ref={keyInput}
                      id="try-key"
                      type={revealKey ? "text" : "password"}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="rdk_…"
                      value={apiKey}
                      onChange={(event) => {
                        setApiKey(event.target.value)
                        try {
                          if (event.target.value) window.sessionStorage.setItem(KEY_STORAGE, event.target.value)
                          else window.sessionStorage.removeItem(KEY_STORAGE)
                        } catch {}
                      }}
                      className="h-full min-w-0 flex-1 bg-transparent px-2 font-mono text-[13px] text-desk-ink outline-none placeholder:text-desk-ink-4"
                    />
                    <button type="button" onClick={() => setRevealKey((current) => !current)} className="flex size-8 items-center justify-center text-desk-ink-3 hover:text-desk-ink" aria-label={revealKey ? "Hide key" : "Show key"}>
                      {revealKey ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-desk-ink-4">Kept in this tab only. Requests go to this RelayDesk with your key, and changes are real.</p>
                </div>
              </div>
            </Card>

            {endpoint.pathParams.length ? (
              <Card title="Path parameters">
                <FieldRows fields={endpoint.pathParams} values={pathValues} onChange={([name], value) => setPathValues((current) => setAt(current, [name], value === undefined ? undefined : String(value)))} showOptional idPrefix="try-path" />
              </Card>
            ) : null}

            {endpoint.query.length ? (
              <Card title="Query parameters" footer={<OptionalToggle hidden={countHidden(endpoint.query, queryValues)} expanded={Boolean(expanded.query)} onToggle={() => setExpanded((current) => ({ ...current, query: !current.query }))} />}>
                <FieldRows fields={endpoint.query} values={queryValues} onChange={(path, value) => setQueryValues((current) => setAt(current, path, value))} showOptional={Boolean(expanded.query)} idPrefix="try-query" />
              </Card>
            ) : null}

            {endpoint.headers.length ? (
              <Card title="Headers" footer={<OptionalToggle hidden={countHidden(endpoint.headers, headerValues)} expanded={Boolean(expanded.header)} onToggle={() => setExpanded((current) => ({ ...current, header: !current.header }))} />}>
                <FieldRows fields={endpoint.headers} values={headerValues} onChange={(path, value) => setHeaderValues((current) => setAt(current, path, value))} showOptional={Boolean(expanded.header)} idPrefix="try-header" />
              </Card>
            ) : null}

            {endpoint.variants.length ? (
              <Card
                title="Body"
                aside={
                  <div role="radiogroup" aria-label="Body editor" className="flex rounded-lg bg-desk-subtle p-0.5 text-[12.5px]">
                    {(["form", "json"] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        role="radio"
                        aria-checked={mode === item}
                        onClick={() => switchMode(item)}
                        className={cn("rounded-md px-2.5 py-1 font-medium text-desk-ink-3", mode === item && "bg-desk-surface text-desk-ink shadow-sm")}
                      >
                        {item === "form" ? "Form" : "JSON"}
                      </button>
                    ))}
                  </div>
                }
                footer={mode === "form" ? <OptionalToggle hidden={countHidden(fields, bodies[variant] ?? {})} expanded={Boolean(expanded.body)} onToggle={() => setExpanded((current) => ({ ...current, body: !current.body }))} /> : null}
              >
                {endpoint.variants.length > 1 ? (
                  <div className="flex flex-wrap gap-1.5 pt-3" role="tablist" aria-label="Body shape">
                    {endpoint.variants.map((item, index) => (
                      <button
                        key={item.title}
                        type="button"
                        role="tab"
                        aria-selected={variant === index}
                        onClick={() => {
                          setVariant(index)
                          if (mode === "json") setJsonText(JSON.stringify(bodies[index] ?? {}, null, 2))
                        }}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-[12.5px] font-medium",
                          variant === index ? "border-brand-500/50 bg-brand-50 text-desk-ink dark:bg-brand-500/10" : "border-desk-line text-desk-ink-3 hover:text-desk-ink"
                        )}
                      >
                        {item.title}
                      </button>
                    ))}
                  </div>
                ) : null}
                {mode === "form" ? (
                  <FieldRows
                    fields={variantFields(variant)}
                    values={bodies[variant] ?? {}}
                    onChange={(path, value) => setBodies((current) => current.map((item, index) => (index === variant ? setAt(item, path, value) : item)))}
                    showOptional={Boolean(expanded.body)}
                    idPrefix="try-body"
                  />
                ) : (
                  <div className="py-3">
                    <textarea
                      aria-label="Request body as JSON"
                      spellCheck={false}
                      rows={14}
                      value={jsonText}
                      onChange={(event) => setJsonText(event.target.value)}
                      aria-invalid={Boolean(parsedJson && "error" in parsedJson)}
                      className={cn(control, "h-auto resize-y py-2.5 font-mono text-[12.5px] leading-relaxed", parsedJson && "error" in parsedJson && "border-red-500/60")}
                    />
                    {parsedJson && "error" in parsedJson ? <p className="mt-1.5 text-[12.5px] text-red-700 dark:text-red-300">{parsedJson.error}</p> : null}
                  </div>
                )}
              </Card>
            ) : null}
          </div>

          {/* Code and response */}
          <div className="space-y-4 border-t border-desk-line bg-desk-subtle/40 p-4 sm:p-5 lg:overflow-y-auto lg:border-t-0 lg:border-l">
            <section aria-label="Request" className="docs-code docs-example">
              <div className="docs-example-head">
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-desk-ink-2">{endpoint.title}</span>
                <Picker
                  label="Language"
                  value={language.tab.label}
                  options={[...SAMPLE_LANGUAGES]}
                  onChange={language.choose}
                  renderOption={(value) => (
                    <span className="inline-flex items-center gap-1.5">
                      <LanguageIcon language={value} />
                      {value}
                    </span>
                  )}
                />
                <CopyButton text={sample.code} label="" />
              </div>
              <CodeView code={sample.code} lang={sample.lang} className="docs-example-body" />
            </section>

            {result ? (
              <section aria-label="Response" aria-live="polite" className="docs-code docs-example">
                <div className="docs-example-head flex-wrap gap-y-1 py-1.5">
                  <span className={cn("rounded-md px-1.5 py-0.5 font-mono text-[12.5px] font-semibold", result.status < 400 ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" : "bg-red-500/12 text-red-700 dark:text-red-300")}>
                    {result.status} {STATUS_TEXT[result.status] ?? ""}
                  </span>
                  <span className="text-[12px] text-desk-ink-3">{result.ms} ms</span>
                  <span className="text-[12px] text-desk-ink-3">{result.size < 1024 ? `${result.size} B` : `${(result.size / 1024).toFixed(1)} KB`}</span>
                  <span className="flex-1" />
                  <button type="button" onClick={() => setResult(null)} className="rounded-md px-2 py-1 text-[12px] font-medium text-desk-ink-3 hover:bg-desk-line/70 hover:text-desk-ink">
                    Examples
                  </button>
                  <CopyButton text={result.body} label="" />
                </div>
                <CodeView code={result.body} lang={result.json ? "json" : "bash"} className="docs-example-body docs-example-tall" />
                {result.headers.length ? (
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-[var(--code-line)] px-4 py-3 font-mono text-[12px]">
                    {result.headers.map(([name, value]) => (
                      <div key={name} className="contents">
                        <dt className="text-desk-ink-3">{name}</dt>
                        <dd className="truncate text-desk-ink" title={value}>
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            ) : exampleResponse ? (
              <section aria-label="Example responses" className="docs-code docs-example">
                <div className="docs-example-head pl-1">
                  <div role="tablist" aria-label="Status code" className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto">
                    {endpoint.responses.map((item, index) => (
                      <button
                        key={item.status}
                        type="button"
                        role="tab"
                        aria-selected={index === example}
                        title={item.description}
                        onClick={() => setExample(index)}
                        className={cn(
                          "relative shrink-0 px-2 py-2.5 font-mono text-[12.5px]",
                          index === example ? cn("font-semibold after:absolute after:inset-x-1.5 after:-bottom-px after:h-0.5 after:rounded-full", item.status < 400 ? "text-emerald-700 after:bg-emerald-500 dark:text-emerald-400" : "text-red-700 after:bg-red-500 dark:text-red-400") : "text-desk-ink-3 hover:text-desk-ink"
                        )}
                      >
                        {item.status}
                      </button>
                    ))}
                  </div>
                  <span className="hidden text-[12px] text-desk-ink-4 sm:inline">Example</span>
                </div>
                <CodeView code={JSON.stringify(exampleResponse.example, null, 2)} lang="json" className="docs-example-body docs-example-tall" />
              </section>
            ) : null}
          </div>
        </div>
      </div>
    </dialog>
  )
}
