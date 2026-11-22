import "server-only"

import { Fragment } from "react"

import { InlineMarkdown } from "@/components/docs/markdown"
import { childFields, constraintsOf, typeLabel, type SchemaMap } from "@/lib/docs/api/fields"
import type { Field } from "@/lib/docs/api/types"
import { cn } from "@/lib/utils"

const MAX_DEPTH = 5

const literal = (value: unknown) => (typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value) ?? "null")

/**
 * Parameters or properties, one row each: name, type, required, what it means, the allowed values,
 * limits and an example. Objects and lists of objects fold their properties away, like
 * openrouter.ai's "Show child attributes".
 */
export function FieldList({
  fields,
  schemas,
  anchor,
  location,
  prefix = "",
  depth = 0,
  className,
}: {
  fields: Field[]
  schemas: SchemaMap
  /** Prefix for each row's id, e.g. "body" → #body.subject. Dotted ids can't clash with heading ids, which never have dots. */
  anchor: string
  /** Shown as a badge, e.g. "path", "query", "header". */
  location?: string
  /** The parent's name for child rows, e.g. "customer." */
  prefix?: string
  depth?: number
  className?: string
}) {
  return (
    <div className={cn("docs-fields", className)}>
      {fields.map((field) => (
        <FieldRow key={field.name} field={field} schemas={schemas} anchor={anchor} location={location} prefix={prefix} depth={depth} />
      ))}
    </div>
  )
}

function FieldRow({ field, schemas, anchor, location, prefix, depth }: { field: Field; schemas: SchemaMap; anchor: string; location?: string; prefix: string; depth: number }) {
  const id = `${anchor}.${prefix}${field.name}`.replace(/\[\]/g, "").replace(/[^A-Za-z0-9_.-]+/g, "-")
  const children = depth < MAX_DEPTH ? childFields(field, schemas) : null
  const values = field.enum ?? (field.type === "array" ? field.items?.enum : undefined)
  return (
    <div className="docs-field" id={id}>
      <div className="docs-field-head">
        <a href={`#${id}`} className="docs-field-name">
          {prefix ? <span className="docs-field-prefix">{prefix}</span> : null}
          {field.name}
        </a>
        <span className="docs-chip">{typeLabel(field)}</span>
        {location ? <span className="docs-chip">{location}</span> : null}
        {field.required ? <span className="docs-chip docs-chip-required">required</span> : null}
        {field.default !== undefined ? (
          <span className="docs-field-default">
            Defaults to <code>{literal(field.default)}</code>
          </span>
        ) : null}
      </div>
      <div className="docs-field-body">
        {field.description ? (
          <p>
            <InlineMarkdown text={field.description} />
          </p>
        ) : null}
        {values?.length ? (
          <p className="docs-field-meta">
            <span>Available options:</span>{" "}
            {values.map((value, index) => (
              <Fragment key={String(value)}>
                <code>{String(value)}</code>
                {index < values.length - 1 ? ", " : null}
              </Fragment>
            ))}
          </p>
        ) : null}
        {constraintsOf(field).map((constraint) => (
          <p key={constraint.label} className="docs-field-meta">
            <span>{constraint.label}:</span> <code>{constraint.value}</code>
          </p>
        ))}
        {field.example !== undefined ? (
          <p className="docs-field-meta">
            <span>Example:</span> <code>{literal(field.example)}</code>
          </p>
        ) : null}
      </div>
      {children?.length ? (
        <details className="docs-children">
          <summary>
            <span className="docs-children-show">Show child attributes</span>
            <span className="docs-children-hide">Hide child attributes</span>
          </summary>
          <FieldList fields={children} schemas={schemas} anchor={anchor} prefix={`${prefix}${field.name}${field.type === "array" ? "[]" : ""}.`} depth={depth + 1} />
        </details>
      ) : null}
    </div>
  )
}
