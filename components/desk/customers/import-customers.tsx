"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { IconAlertTriangle, IconArrowRight, IconCircleCheck, IconFileSpreadsheet, IconLoader2, IconUpload } from "@tabler/icons-react"

import { FIELD_NAMES, hasIdentityColumn, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS, planColumns, readContactRow, SAMPLE_IMPORT_CSV, type ColumnPlan } from "@/lib/shared/contact-import"
import { parseCsv } from "@/lib/shared/csv"
import { api, errorMessage } from "@/lib/client/api"
import { primaryButton } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface ImportResult {
  total: number
  created: number
  updated: number
  unchanged: number
  skipped: number
  errors: { row: number; error: string }[]
}

interface Preview {
  file: File
  plan: ColumnPlan[]
  rows: number
  invalid: number
}

/** Excel's plain "CSV" uses the computer's legacy code page rather than UTF-8. */
function decode(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder("windows-1252").decode(bytes)
  }
}

const size = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)
const plural = (count: number, one: string, many: string) => `${count.toLocaleString()} ${count === 1 ? one : many}`

function columnTarget(column: ColumnPlan) {
  if (column.kind === "field") return <span className="font-medium text-desk-ink">{FIELD_NAMES[column.field]}</span>
  if (column.kind === "custom") return <span className="text-desk-ink-2">Custom field</span>
  return <span className="text-desk-ink-3">Skipped · {column.reason}</span>
}

export function ImportCustomersDialog() {
  const client = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)

  function reset() {
    setPreview(null)
    setProblem(null)
    setResult(null)
    if (input.current) input.current.value = ""
  }

  async function choose(file: File | undefined) {
    reset()
    if (!file) return
    if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) return setProblem("That's a spreadsheet file. Save it as CSV first (File → Save as → CSV), then choose the CSV.")
    if (file.size > MAX_IMPORT_BYTES) return setProblem(`That file is ${size(file.size)}. Import up to 4 MB at a time; split bigger lists into several files.`)
    const table = parseCsv(decode(await file.arrayBuffer()))
    if (!table.length) return setProblem("That file is empty.")
    const [headers, ...rows] = table
    const plan = planColumns(headers)
    if (!hasIdentityColumn(plan)) return setProblem("We couldn't find a name, email, phone or ID column. The first row of the file should have the column names, like the sample.")
    if (!rows.length) return setProblem("The file only has column names, no customers.")
    if (rows.length > MAX_IMPORT_ROWS) return setProblem(`That's ${rows.length.toLocaleString()} customers. Import up to ${MAX_IMPORT_ROWS.toLocaleString()} at a time.`)
    const invalid = rows.filter((cells, index) => readContactRow(cells, plan, index + 2).error).length
    setPreview({ file, plan, rows: rows.length, invalid })
  }

  async function submit() {
    if (!preview) return
    setPending(true)
    setProblem(null)
    try {
      const body = new FormData()
      body.set("file", preview.file)
      setResult(await api.post<ImportResult>("/api/app/contacts/import", body))
      void client.invalidateQueries({ queryKey: ["contacts"] })
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  const ready = preview ? preview.rows - preview.invalid : 0

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reset()
          setOpen(true)
        }}
        className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3.5 text-[12.5px] font-medium hover:bg-desk-subtle"
      >
        <IconUpload className="size-4" />
        Import
      </button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="max-h-[92dvh] gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogHeader className="border-b border-desk-line px-5 pt-4 pb-3">
            <DialogTitle className="text-base">{result ? "Import finished" : "Import customers"}</DialogTitle>
            <DialogDescription>{result ? preview?.file.name : "From a CSV file: a spreadsheet, your shop or another help desk."}</DialogDescription>
          </DialogHeader>

          <div className="max-h-[calc(92dvh-150px)] space-y-4 overflow-y-auto px-5 py-5 text-[13px]">
            {result ? (
              <>
                <div className="flex gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-200">
                  <IconCircleCheck className="mt-0.5 size-5 shrink-0" />
                  <p>
                    {[
                      result.created ? `Added ${plural(result.created, "new customer", "new customers")}` : "No new customers",
                      result.updated ? `updated ${result.updated.toLocaleString()}` : null,
                      result.unchanged ? `${result.unchanged.toLocaleString()} already up to date` : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    .
                  </p>
                </div>
                {result.skipped ? (
                  <div>
                    <p className="mb-2 font-semibold text-desk-ink">{plural(result.skipped, "row was", "rows were")} skipped</p>
                    <ul className="max-h-56 divide-y divide-desk-line overflow-y-auto rounded-lg border border-desk-line">
                      {result.errors.map((item) => (
                        <li key={item.row} className="flex gap-3 px-3 py-2">
                          <span className="w-14 shrink-0 text-desk-ink-3 tabular-nums">Row {item.row}</span>
                          <span className="text-desk-ink-2">{item.error}</span>
                        </li>
                      ))}
                    </ul>
                    {result.skipped > result.errors.length ? <p className="mt-2 text-[12px] text-desk-ink-3">…and {(result.skipped - result.errors.length).toLocaleString()} more.</p> : null}
                    <p className="mt-2 text-[12px] text-desk-ink-3">Fix those rows in your file and import it again. Customers that were already added won&apos;t be duplicated.</p>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {preview ? (
                  <div className="flex items-center gap-3 rounded-xl border border-desk-line p-3">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                      <IconFileSpreadsheet className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-desk-ink">{preview.file.name}</span>
                      <span className="block text-[12px] text-desk-ink-3">
                        {size(preview.file.size)} · {plural(preview.rows, "customer", "customers")}
                      </span>
                    </span>
                    <button type="button" onClick={() => input.current?.click()} className="shrink-0 text-[12.5px] font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                      Choose another
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="import-customers-file"
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragging(true)
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault()
                      setDragging(false)
                      void choose(event.dataTransfer.files[0])
                    }}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-9 text-center transition-colors",
                      dragging ? "border-brand-400 bg-brand-50 dark:bg-brand-400/10" : "border-desk-line hover:border-desk-ink-4 hover:bg-desk-subtle/60"
                    )}
                  >
                    <IconUpload className="size-6 text-desk-ink-3" />
                    <span className="font-semibold text-desk-ink">Drop a CSV file here, or click to choose one</span>
                    <span className="text-[12px] text-desk-ink-3">Up to {MAX_IMPORT_ROWS.toLocaleString()} customers or 4 MB</span>
                  </label>
                )}
                <input ref={input} id="import-customers-file" type="file" accept=".csv,text/csv" aria-label="CSV file" className="sr-only" onChange={(event) => void choose(event.target.files?.[0])} />

                {problem ? (
                  <p className="flex gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-red-800 dark:bg-red-400/10 dark:text-red-200">
                    <IconAlertTriangle className="mt-px size-4 shrink-0" />
                    {problem}
                  </p>
                ) : null}

                {preview ? (
                  <>
                    <div>
                      <p className="mb-2 font-semibold text-desk-ink">How the columns will be used</p>
                      <ul className="divide-y divide-desk-line rounded-lg border border-desk-line">
                        {preview.plan.map((column) => (
                          <li key={column.index} className="flex items-center gap-2 px-3 py-2">
                            <span className="min-w-0 flex-1 truncate text-desk-ink-2">{column.header || <em className="text-desk-ink-3">Untitled column</em>}</span>
                            <IconArrowRight className="size-3.5 shrink-0 text-desk-ink-4" />
                            <span className="w-[45%] shrink-0 truncate">{columnTarget(column)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {preview.invalid ? (
                      <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
                        <IconAlertTriangle className="mt-px size-4 shrink-0" />
                        {plural(preview.invalid, "row has a problem", "rows have problems")} and will be skipped. You&apos;ll see which after the import.
                      </p>
                    ) : null}
                  </>
                ) : null}

                <p className="text-[12.5px] leading-relaxed text-desk-ink-3">
                  Customers you already have are matched by customer ID, then email, then phone, and updated with the file&apos;s values; empty cells don&apos;t erase anything. Columns we
                  don&apos;t recognise become custom fields.{" "}
                  <a
                    href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_IMPORT_CSV)}`}
                    download="relaydesk-customers-sample.csv"
                    className="font-medium text-[#1264d6] hover:underline dark:text-blue-400"
                  >
                    Download a sample file
                  </a>
                </p>
              </>
            )}
          </div>

          <DialogFooter className="m-0 border-t border-desk-line p-4">
            {result ? (
              <Button type="button" onClick={() => setOpen(false)} className={primaryButton}>
                Done
              </Button>
            ) : (
              <>
                <Button variant="outline" type="button" disabled={pending} onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" disabled={!preview || !ready || pending} onClick={() => void submit()} className={primaryButton}>
                  {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
                  {preview && ready ? `Import ${plural(ready, "customer", "customers")}` : "Import"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
