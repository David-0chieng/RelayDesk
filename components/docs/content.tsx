import Link from "next/link"
import type { ReactNode } from "react"
import { IconAlertTriangle, IconArrowLeft, IconArrowRight, IconBulb, IconInfoCircle, IconShieldLock } from "@tabler/icons-react"

import { docsNeighbours, docsPage } from "@/lib/docs/nav"
import { cn } from "@/lib/utils"

import { DocsToc } from "./docs-toc"

/* ───────── Page frame ───────── */

/** Every docs page: title and lead from the navigation, the content, and previous/next links. */
export function DocsArticle({ href, lead, wide = false, children }: { href: string; lead?: ReactNode; wide?: boolean; children: ReactNode }) {
  const page = docsPage(href)
  const { previous, next } = docsNeighbours(href)
  return (
    <div className="flex gap-12">
      <article data-docs-article className={cn("min-w-0 flex-1", wide ? "max-w-[1180px]" : "max-w-[46rem]")}>
        <header className="mb-9">
          <p className="mb-2.5 text-[13px] font-semibold text-brand-700 dark:text-brand-400">{page.section}</p>
          <h1 className="text-[2rem] leading-tight font-semibold tracking-[-0.02em] text-desk-ink sm:text-[2.25rem]">{page.title}</h1>
          <p className="mt-3.5 max-w-[44rem] text-[17px] leading-relaxed text-desk-ink-3">{lead ?? page.description}</p>
        </header>
        <div className="docs-prose">{children}</div>
        <nav aria-label="Previous and next pages" className="mt-16 grid gap-3 border-t border-desk-line pt-8 sm:grid-cols-2">
          {previous ? (
            <Link href={previous.href} className="group rounded-xl border border-desk-line px-4 py-3.5 transition-colors hover:border-desk-ink-4">
              <span className="flex items-center gap-1.5 text-[12.5px] text-desk-ink-3">
                <IconArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" /> Previous
              </span>
              <span className="mt-0.5 block font-medium text-desk-ink">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={next.href} className="group rounded-xl border border-desk-line px-4 py-3.5 text-right transition-colors hover:border-desk-ink-4">
              <span className="flex items-center justify-end gap-1.5 text-[12.5px] text-desk-ink-3">
                Next <IconArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-0.5 block font-medium text-desk-ink">{next.title}</span>
            </Link>
          ) : null}
        </nav>
      </article>
      {wide ? null : <DocsToc />}
    </div>
  )
}

/* ───────── Headings ───────── */

export function H2({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={className}>
      <a href={`#${id}`} className="docs-anchor">
        {children}
      </a>
    </h2>
  )
}

export function H3({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id}>
      <a href={`#${id}`} className="docs-anchor">
        {children}
      </a>
    </h3>
  )
}

/* ───────── Callouts ───────── */

const CALLOUTS = {
  note: { icon: IconInfoCircle, box: "border-sky-200 bg-sky-50/70 dark:border-sky-400/20 dark:bg-sky-400/[0.06]", icon_: "text-sky-600 dark:text-sky-400" },
  tip: { icon: IconBulb, box: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/20 dark:bg-emerald-400/[0.06]", icon_: "text-emerald-600 dark:text-emerald-400" },
  warning: { icon: IconAlertTriangle, box: "border-amber-200 bg-amber-50/80 dark:border-amber-400/25 dark:bg-amber-400/[0.07]", icon_: "text-amber-600 dark:text-amber-400" },
  security: { icon: IconShieldLock, box: "border-rose-200 bg-rose-50/70 dark:border-rose-400/20 dark:bg-rose-400/[0.06]", icon_: "text-rose-600 dark:text-rose-400" },
} as const

export function Callout({ type = "note", title, children }: { type?: keyof typeof CALLOUTS; title?: string; children: ReactNode }) {
  const style = CALLOUTS[type]
  const Icon = style.icon
  return (
    <div className={cn("docs-callout flex gap-3 rounded-xl border px-4 py-3.5 text-[14.5px] leading-relaxed text-desk-ink-2", style.box)}>
      <Icon className={cn("mt-[3px] size-[18px] shrink-0", style.icon_)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold text-desk-ink">{title}</p> : null}
        <div className="docs-callout-body">{children}</div>
      </div>
    </div>
  )
}

/* ───────── Steps and cards ───────── */

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="docs-steps">{children}</ol>
}

export function Step({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <li className="docs-step">
      {id ? (
        <h3 id={id}>
          <a href={`#${id}`} className="docs-anchor">
            {title}
          </a>
        </h3>
      ) : (
        <h3>{title}</h3>
      )}
      <div className="docs-step-body">{children}</div>
    </li>
  )
}

export function Cards({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) {
  return <div className={cn("docs-cards grid gap-3 sm:grid-cols-2", columns === 3 && "lg:grid-cols-3")}>{children}</div>
}

export function Card({ href, title, icon, children }: { href: string; title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className="group flex flex-col rounded-xl border border-desk-line bg-desk-surface p-4 transition-[border-color,box-shadow] hover:border-desk-ink-4 hover:shadow-sm">
      {icon ? <span className="mb-3 flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-400/10 dark:text-brand-300 [&_svg]:size-[18px]">{icon}</span> : null}
      <span className="flex items-center gap-1 font-semibold text-desk-ink">
        {title}
        <IconArrowRight className="size-3.5 text-desk-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-desk-ink-2" />
      </span>
      <span className="mt-1 text-[14px] leading-relaxed text-desk-ink-3">{children}</span>
    </Link>
  )
}

/* ───────── API reference ───────── */

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE"

const METHOD_STYLE: Record<HttpMethod, string> = {
  GET: "text-emerald-700 bg-emerald-50 ring-emerald-600/15 dark:text-emerald-300 dark:bg-emerald-400/10 dark:ring-emerald-400/20",
  POST: "text-sky-700 bg-sky-50 ring-sky-600/15 dark:text-sky-300 dark:bg-sky-400/10 dark:ring-sky-400/20",
  PATCH: "text-amber-800 bg-amber-50 ring-amber-600/20 dark:text-amber-300 dark:bg-amber-400/10 dark:ring-amber-400/20",
  DELETE: "text-rose-700 bg-rose-50 ring-rose-600/15 dark:text-rose-300 dark:bg-rose-400/10 dark:ring-rose-400/20",
}

export function MethodBadge({ method, className }: { method: HttpMethod; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center rounded px-1.5 font-mono text-[11px] font-semibold tracking-wide ring-1 ring-inset", METHOD_STYLE[method], className)}>
      {method}
    </span>
  )
}

/** Shows `:id`-style placeholders in a quieter colour. */
function PathText({ path }: { path: string }) {
  return (
    <>
      {path.split(/(:[a-zA-Z]+)/).map((part, index) =>
        part.startsWith(":") ? (
          <span key={index} className="text-desk-ink-3">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  )
}

export function Endpoint({ method, path, permission }: { method: HttpMethod; path: string; permission?: string }) {
  return (
    <div className="not-prose flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-desk-line bg-desk-subtle/60 px-3 py-2.5">
      <MethodBadge method={method} />
      <code className="min-w-0 font-mono text-[13.5px] break-all text-desk-ink">
        <PathText path={path} />
      </code>
      {permission ? (
        <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-desk-ink-3">
          Permission <code className="rounded bg-desk-surface px-1.5 py-0.5 font-mono text-[11.5px] text-desk-ink-2 ring-1 ring-desk-line">{permission}</code>
        </span>
      ) : null}
    </div>
  )
}

/** The endpoints on a reference page, linking to each one. */
export function EndpointList({ items }: { items: { method: HttpMethod; path: string; href: string; title: string }[] }) {
  return (
    <div className="not-prose overflow-hidden rounded-xl border border-desk-line">
      <p className="border-b border-desk-line bg-desk-subtle/60 px-4 py-2 text-[12px] font-semibold tracking-wide text-desk-ink-3 uppercase">Endpoints</p>
      <ul className="divide-y divide-desk-line">
        {items.map((item) => (
          <li key={`${item.method} ${item.path}`}>
            <a href={item.href} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-desk-subtle/60">
              <MethodBadge method={item.method} className="w-[60px] justify-center" />
              <code className="font-mono text-[13px] text-desk-ink">
                <PathText path={item.path} />
              </code>
              <span className="ml-auto text-[13px] text-desk-ink-3">{item.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One endpoint: explanation and parameters on the left, examples on the right on wide screens. */
export function ApiEndpoint({
  id,
  title,
  method,
  path,
  permission,
  examples,
  children,
}: {
  id: string
  title: string
  method: HttpMethod
  path: string
  permission?: string
  examples: ReactNode
  children: ReactNode
}) {
  return (
    <section className="docs-endpoint not-prose grid gap-x-10 gap-y-6 border-t border-desk-line pt-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 id={id} className="docs-endpoint-title">
          <a href={`#${id}`} className="docs-anchor">
            {title}
          </a>
        </h2>
        <div className="mt-4">
          <Endpoint method={method} path={path} permission={permission} />
        </div>
        <div className="docs-prose mt-5">{children}</div>
      </div>
      <div className="min-w-0 space-y-4 xl:sticky xl:top-[84px] xl:max-h-[calc(100dvh-104px)] xl:self-start xl:overflow-y-auto">{examples}</div>
    </section>
  )
}

/** A resource's fields, beside an example object. */
export function ObjectSection({ id, title, children, example }: { id: string; title: string; children: ReactNode; example: ReactNode }) {
  return (
    <section className="not-prose grid gap-x-10 gap-y-6 border-t border-desk-line pt-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <h2 id={id} className="docs-endpoint-title">
          <a href={`#${id}`} className="docs-anchor">
            {title}
          </a>
        </h2>
        <div className="docs-prose mt-5">{children}</div>
      </div>
      <div className="min-w-0 xl:sticky xl:top-[84px] xl:max-h-[calc(100dvh-104px)] xl:self-start xl:overflow-y-auto">{example}</div>
    </section>
  )
}

/* ───────── Parameters and fields ───────── */

export function Params({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="docs-params not-prose">
      {title ? <p className="border-b border-desk-line pb-2 text-[13px] font-semibold text-desk-ink">{title}</p> : null}
      <ul className="divide-y divide-desk-line">{children}</ul>
    </div>
  )
}

export function Param({
  name,
  type,
  required,
  defaultValue,
  children,
}: {
  name: string
  type: string
  required?: boolean
  defaultValue?: string
  children?: ReactNode
}) {
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <code className="font-mono text-[13.5px] font-semibold text-desk-ink">{name}</code>
        <span className="font-mono text-[12px] text-desk-ink-3">{type}</span>
        {required ? <span className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-400">Required</span> : null}
        {defaultValue ? (
          <span className="text-[12px] text-desk-ink-3">
            Default <code className="font-mono text-desk-ink-2">{defaultValue}</code>
          </span>
        ) : null}
      </div>
      {children ? <div className="docs-param-body mt-1.5 text-[14px] leading-relaxed text-desk-ink-2">{children}</div> : null}
    </li>
  )
}

/** Fields nested inside an object parameter, folded away until someone wants them. */
export function ChildParams({ label = "child attributes", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="group/child mt-2.5 rounded-lg border border-desk-line">
      <summary className="cursor-pointer list-none px-3 py-1.5 text-[12.5px] font-medium text-desk-ink-2 select-none hover:text-desk-ink [&::-webkit-details-marker]:hidden">
        <span className="group-open/child:hidden">Show {label}</span>
        <span className="hidden group-open/child:inline">Hide {label}</span>
      </summary>
      <ul className="divide-y divide-desk-line border-t border-desk-line px-3">{children}</ul>
    </details>
  )
}

/** A small table, styled for the docs. */
export function Table({ head, rows }: { head: ReactNode[]; rows: ReactNode[][] }) {
  return (
    <div className="docs-table not-prose overflow-x-auto rounded-xl border border-desk-line">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead className="bg-desk-subtle/70">
          <tr>
            {head.map((cell, index) => (
              <th key={index} className="border-b border-desk-line px-3.5 py-2.5 text-[12.5px] font-semibold whitespace-nowrap text-desk-ink-2">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-desk-line">
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td key={column} className="px-3.5 py-2.5 align-top leading-relaxed text-desk-ink-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A keyboard key or a menu path step, e.g. Settings → API & webhooks. */
export function Path({ children }: { children: ReactNode }) {
  return <span className="font-medium text-desk-ink">{children}</span>
}
