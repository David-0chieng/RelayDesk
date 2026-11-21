"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { IconCheck, IconCopy, IconLoader2 } from "@tabler/icons-react"

import { ApiError, errorMessage } from "@/lib/client/api"
import { useToast } from "@/lib/client/toast"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export const inputClass =
  "h-10 w-full min-w-0 rounded-lg border border-desk-line bg-desk-surface px-3 text-[14px] text-desk-ink outline-none transition-[border-color,box-shadow] placeholder:text-desk-ink-4 focus:border-brand-400 focus:ring-3 focus:ring-brand-400/20 disabled:opacity-60 aria-invalid:border-red-400"
export const textareaClass =
  "w-full min-w-0 rounded-lg border border-desk-line bg-desk-surface px-3 py-2 text-[14px] leading-relaxed text-desk-ink outline-none transition-[border-color,box-shadow] placeholder:text-desk-ink-4 focus:border-brand-400 focus:ring-3 focus:ring-brand-400/20 aria-invalid:border-red-400"
export const primaryButton = "bg-brand-400 text-brand-950 hover:bg-brand-300 disabled:opacity-60"

/** Explains why something is switched off in the shared demo workspace. */
export function DemoNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "rounded-[10px] border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-brand-900 dark:border-brand-400/20 dark:bg-brand-400/10 dark:text-brand-200",
        className
      )}
    >
      {children}
    </p>
  )
}

export function SettingsCard({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn("rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-desk-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-desk-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-desk-ink-3">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  )
}

export function Field({
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string
  hint?: React.ReactNode
  error?: string
  optional?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <span className="text-[13px] font-medium text-desk-ink">
        {label}
        {optional ? <span className="font-normal text-desk-ink-3"> (optional)</span> : null}
      </span>
      {children}
      {error ? <span className="text-[12px] text-red-600 dark:text-red-400">{error}</span> : hint ? <span className="text-[12px] text-desk-ink-3">{hint}</span> : null}
    </label>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint?: React.ReactNode
  disabled?: boolean
}) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4", disabled && "cursor-not-allowed opacity-60")}>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-desk-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-[12.5px] text-desk-ink-3">{hint}</span> : null}
      </span>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className="mt-0.5 shrink-0 data-checked:bg-brand-500 data-unchecked:bg-[#dfe2ec] dark:data-unchecked:bg-desk-line"
      />
    </label>
  )
}

export function SaveButton({ pending, disabled, children = "Save changes", ...props }: { pending: boolean } & React.ComponentProps<typeof Button>) {
  return (
    <Button type="submit" disabled={pending || disabled} className={cn("h-10 rounded-[10px] px-4", primaryButton)} {...props}>
      {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
      {children}
    </Button>
  )
}

/** Runs an API call, shows the outcome, and refreshes the server-rendered settings page. */
export function useAction() {
  const router = useRouter()
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const [, startTransition] = useTransition()
  const [fields, setFields] = useState<Record<string, string>>({})

  async function run<T>(work: () => Promise<T>, options: { success?: string; refresh?: boolean } = {}): Promise<T | null> {
    setPending(true)
    setFields({})
    try {
      const result = await work()
      if (options.success) toast(options.success)
      if (options.refresh !== false) startTransition(() => router.refresh())
      return result
    } catch (error) {
      if (error instanceof ApiError && error.fields) setFields(error.fields)
      toast(errorMessage(error), { tone: "error" })
      return null
    } finally {
      setPending(false)
    }
  }

  return { run, pending, fields }
}

export function CopyField({ value, label, multiline = false }: { value: string; label?: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="grid gap-1.5">
      {label ? <span className="text-[13px] font-medium text-desk-ink">{label}</span> : null}
      <div className="flex items-start gap-2">
        {multiline ? (
          <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-desk-line bg-desk-subtle px-3 py-2.5 font-mono text-[12px] leading-relaxed whitespace-pre-wrap break-all text-desk-ink">
            {value}
          </pre>
        ) : (
          <input readOnly value={value} onFocus={(event) => event.currentTarget.select()} className={cn(inputClass, "bg-desk-subtle font-mono text-[12.5px]")} />
        )}
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0 rounded-[10px]"
          onClick={() => {
            void navigator.clipboard?.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? <IconCheck className="size-4 text-emerald-600" /> : <IconCopy className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  )
}

/** A destructive button that asks first. */
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel = "Delete",
  onConfirm,
  variant = "link",
}: {
  label: React.ReactNode
  title: string
  description: React.ReactNode
  confirmLabel?: string
  onConfirm: () => Promise<unknown> | void
  variant?: "link" | "button" | "icon"
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          variant === "link" && "text-[13px] font-medium text-red-600 hover:underline dark:text-red-400",
          variant === "button" && "inline-flex h-10 items-center rounded-[10px] border border-red-200 px-4 text-[13px] font-medium text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-400/10",
          variant === "icon" && "inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-400/10"
        )}
      >
        {label}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onConfirm()
                  setOpen(false)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? <IconLoader2 className="size-4 animate-spin" /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-desk-line px-6 py-10 text-center">
      <p className="text-[14px] font-semibold text-desk-ink">{title}</p>
      <p className="max-w-sm text-[13px] text-desk-ink-3">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  )
}
