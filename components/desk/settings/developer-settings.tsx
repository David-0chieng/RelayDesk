"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
  IconBook2,
  IconChevronDown,
  IconExternalLink,
  IconKey,
  IconLoader2,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconRotateClockwise,
  IconSend,
  IconTrash,
} from "@tabler/icons-react"

import { api } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"
import { formatDuration, formatRelative } from "@/lib/client/format"
import { useNow } from "@/components/desk/parts"
import { ConfirmButton, CopyField, DemoNote, EmptyState, Field, inputClass, primaryButton, SettingsCard, Toggle, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/* ───────────── SLA policies ───────────── */

export interface SlaRow {
  id: string
  name: string
  description: string
  firstResponseMinutes: number | null
  nextResponseMinutes: number | null
  resolutionMinutes: number | null
  businessHoursOnly: boolean
}

type Unit = "minutes" | "hours" | "days"
const FACTOR: Record<Unit, number> = { minutes: 1, hours: 60, days: 1440 }

function split(minutes: number | null): { amount: string; unit: Unit } {
  if (minutes === null) return { amount: "", unit: "hours" }
  if (minutes % 1440 === 0) return { amount: String(minutes / 1440), unit: "days" }
  if (minutes % 60 === 0) return { amount: String(minutes / 60), unit: "hours" }
  return { amount: String(minutes), unit: "minutes" }
}

function DurationInput({ value, onChange }: { value: { amount: string; unit: Unit }; onChange: (value: { amount: string; unit: Unit }) => void }) {
  return (
    <span className="flex gap-2">
      <input
        type="number"
        min={1}
        className={cn(inputClass, "w-24")}
        value={value.amount}
        placeholder="—"
        onChange={(event) => onChange({ ...value, amount: event.target.value })}
      />
      <select className={cn(inputClass, "w-28")} value={value.unit} onChange={(event) => onChange({ ...value, unit: event.target.value as Unit })}>
        <option value="minutes">minutes</option>
        <option value="hours">hours</option>
        <option value="days">days</option>
      </select>
    </span>
  )
}

export function SlaSettings({ policies, defaultPolicyId }: { policies: SlaRow[]; defaultPolicyId: string | null }) {
  const action = useAction()
  const [editing, setEditing] = useState<null | {
    id: string
    name: string
    description: string
    first: { amount: string; unit: Unit }
    next: { amount: string; unit: Unit }
    resolution: { amount: string; unit: Unit }
    businessHoursOnly: boolean
  }>(null)
  const open = (policy?: SlaRow) =>
    setEditing({
      id: policy?.id ?? "",
      name: policy?.name ?? "",
      description: policy?.description ?? "",
      first: split(policy ? policy.firstResponseMinutes : 60),
      next: split(policy ? policy.nextResponseMinutes : 240),
      resolution: split(policy ? policy.resolutionMinutes : 1440),
      businessHoursOnly: policy?.businessHoursOnly ?? true,
    })
  const minutes = (value: { amount: string; unit: Unit }) => (value.amount ? Math.round(Number(value.amount) * FACTOR[value.unit]) : null)
  const target = (value: number | null) => (value === null ? "—" : formatDuration(value * 60))

  return (
    <>
      <SettingsCard
        title="SLA policies"
        description="Promises about how fast you answer. Conversations show a countdown, and the assignee and admins are told when one is missed."
        actions={
          <Button type="button" onClick={() => open()} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
            <IconPlus className="size-4" />
            New policy
          </Button>
        }
        bodyClassName={policies.length ? "p-0" : undefined}
      >
        {policies.length === 0 ? (
          <EmptyState title="No SLA policies" body="Create one, then make it the default in General settings or apply it with an automation rule (say, for VIP customers)." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-desk-line text-[12px] text-desk-ink-3">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Policy</th>
                  <th className="px-3 py-2.5 font-medium">First response</th>
                  <th className="px-3 py-2.5 font-medium">Next response</th>
                  <th className="px-3 py-2.5 font-medium">Resolution</th>
                  <th className="px-3 py-2.5 font-medium">Clock</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-desk-line">
                {policies.map((policy) => (
                  <tr key={policy.id}>
                    <td className="px-5 py-3">
                      <span className="font-semibold text-desk-ink">{policy.name}</span>
                      {policy.id === defaultPolicyId ? (
                        <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800 dark:bg-brand-400/15 dark:text-brand-300">Default</span>
                      ) : null}
                      {policy.description ? <span className="block text-[12px] text-desk-ink-3">{policy.description}</span> : null}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.firstResponseMinutes)}</td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.nextResponseMinutes)}</td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.resolutionMinutes)}</td>
                    <td className="px-3 py-3 text-desk-ink-2">{policy.businessHoursOnly ? "Business hours" : "24/7"}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        aria-label={`Edit ${policy.name}`}
                        onClick={() => open(policy)}
                        className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"
                      >
                        <IconPencil className="size-4" />
                      </button>
                      <ConfirmButton
                        variant="icon"
                        label={<IconTrash className="size-4" />}
                        title={`Delete ${policy.name}?`}
                        description="Conversations using it stop having targets."
                        onConfirm={() => action.run(() => api.delete(`/api/app/sla-policies/${policy.id}`), { success: "Policy deleted" })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsCard>
      {editing ? (
        <Dialog open onOpenChange={(value) => !value && setEditing(null)}>
          <DialogContent className="gap-4 p-5 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-base">{editing.id ? `Edit ${editing.name}` : "New SLA policy"}</DialogTitle>
              <DialogDescription>Leave a target empty if you don&apos;t want to track it.</DialogDescription>
            </DialogHeader>
            <form
              id="sla-form"
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault()
                const body = {
                  name: editing.name,
                  description: editing.description,
                  firstResponseMinutes: minutes(editing.first),
                  nextResponseMinutes: minutes(editing.next),
                  resolutionMinutes: minutes(editing.resolution),
                  businessHoursOnly: editing.businessHoursOnly,
                }
                const done = await action.run(() => (editing.id ? api.patch(`/api/app/sla-policies/${editing.id}`, body) : api.post("/api/app/sla-policies", body)), {
                  success: "Policy saved",
                })
                if (done) setEditing(null)
              }}
            >
              <Field label="Name" error={action.fields.name}>
                <input
                  className={inputClass}
                  required
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  placeholder="Standard"
                  autoFocus
                />
              </Field>
              <Field label="Description" optional>
                <input className={inputClass} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} />
              </Field>
              <Field label="First response within" hint="From when the conversation starts to the team's first reply.">
                <DurationInput value={editing.first} onChange={(first) => setEditing({ ...editing, first })} />
              </Field>
              <Field label="Next response within" hint="Each time the customer writes again and is waiting.">
                <DurationInput value={editing.next} onChange={(next) => setEditing({ ...editing, next })} />
              </Field>
              <Field label="Resolve within" hint="From the start of the conversation to resolved.">
                <DurationInput value={editing.resolution} onChange={(resolution) => setEditing({ ...editing, resolution })} />
              </Field>
              <Toggle
                checked={editing.businessHoursOnly}
                onChange={(businessHoursOnly) => setEditing({ ...editing, businessHoursOnly })}
                label="Only count business hours"
                hint="Nights and weekends don't use up the time."
              />
            </form>
            <DialogFooter className="-mx-5 -mb-5 p-4">
              <Button variant="outline" type="button" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" form="sla-form" disabled={action.pending} className={primaryButton}>
                {action.pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Save policy
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}

/* ───────────── API keys and webhooks ───────────── */

/* ───────────── API keys, request log and webhooks ───────────── */

export type ApiAccess = "none" | "read" | "write"
export interface ApiKeyPermissions {
  conversations: ApiAccess
  contacts: ApiAccess
}

export interface ApiKeyRow {
  id: string
  name: string
  prefix: string
  lastFour: string | null
  permissions: ApiKeyPermissions
  createdBy: string | null
  createdAt: string
  lastUsedAt: string | null
  lastUsedIp: string | null
  expiresAt: string | null
  replacedBy: { id: string; name: string } | null
}

export interface WebhookRow {
  id: string
  url: string
  description: string
  events: string[]
  enabled: boolean
  lastStatus: number | null
  lastError: string | null
  lastDeliveredAt: string | null
  previousSecretExpiresAt: string | null
}

interface RequestLogRow {
  id: string
  requestId: string
  method: string
  path: string
  status: number
  durationMs: number
  ip: string | null
  errorCode: string | null
  key: { id: string; name: string } | null
  createdAt: string
}

const EVENT_LABELS: Record<string, string> = {
  conversation_created: "Conversation created",
  conversation_updated: "Conversation updated",
  conversation_resolved: "Conversation resolved",
  message_created: "Message created",
  contact_created: "Customer created",
  contact_updated: "Customer updated",
  csat_submitted: "Rating submitted",
}
/** Deliveries can also be the test event, which isn't something you subscribe to. */
const deliveryLabel = (event: string) => (event === "ping" ? "Test event" : (EVENT_LABELS[event] ?? event))

const RESOURCES: Array<{ key: keyof ApiKeyPermissions; label: string; hint: string }> = [
  { key: "conversations", label: "Conversations", hint: "Conversations, their messages and notes" },
  { key: "contacts", label: "Customers", hint: "Customer profiles and custom fields" },
]
const ACCESS_LABELS: Record<ApiAccess, string> = { none: "None", read: "Read", write: "Read & write" }
const FULL: ApiKeyPermissions = { conversations: "write", contacts: "write" }
const READ_ONLY: ApiKeyPermissions = { conversations: "read", contacts: "read" }
const EXPIRY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "No expiry" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
]
const GRACE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "Stop it now" },
  { value: 1, label: "1 hour" },
  { value: 24, label: "24 hours" },
  { value: 72, label: "3 days" },
  { value: 168, label: "7 days" },
]

const samePermissions = (a: ApiKeyPermissions, b: ApiKeyPermissions) => a.conversations === b.conversations && a.contacts === b.contacts
const accessSummary = (permissions: ApiKeyPermissions) =>
  samePermissions(permissions, FULL)
    ? "Full access"
    : samePermissions(permissions, READ_ONLY)
      ? "Read only"
      : RESOURCES.filter((resource) => permissions[resource.key] !== "none")
          .map((resource) => `${resource.label}: ${permissions[resource.key] === "write" ? "write" : "read"}`)
          .join(" · ")

/** "in 5 minutes", "in 3 hours", "in 12 days". */
function formatUntil(iso: string, now: number) {
  const minutes = Math.max(1, Math.round((new Date(iso).getTime() - now) / 60_000))
  if (minutes < 60) return `in ${minutes} minute${minutes === 1 ? "" : "s"}`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `in ${hours} hour${hours === 1 ? "" : "s"}`
  return `in ${Math.round(hours / 24)} days`
}

const smallButton = "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
const docsLink = "inline-flex items-center gap-1 font-medium text-[#1264d6] hover:underline dark:text-blue-400"

function KeyStatus({ apiKey, now }: { apiKey: ApiKeyRow; now: number }) {
  if (!now) return null
  const expired = apiKey.expiresAt ? new Date(apiKey.expiresAt).getTime() <= now : false
  if (apiKey.replacedBy) {
    return (
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[11px] font-semibold",
          expired ? "bg-desk-subtle text-desk-ink-3" : "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200"
        )}
      >
        {expired ? "Rolled · stopped working" : `Rolled · stops working ${formatUntil(apiKey.expiresAt!, now)}`}
      </span>
    )
  }
  if (expired) return <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-400/10 dark:text-red-300">Expired</span>
  if (!apiKey.expiresAt) return null
  const soon = new Date(apiKey.expiresAt).getTime() - now < 14 * 86_400_000
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
        soon ? "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200" : "bg-desk-subtle text-desk-ink-2"
      )}
    >
      Expires {formatUntil(apiKey.expiresAt, now)}
    </span>
  )
}

function PermissionsField({ value, onChange }: { value: ApiKeyPermissions; onChange: (value: ApiKeyPermissions) => void }) {
  const preset = samePermissions(value, FULL) ? "full" : samePermissions(value, READ_ONLY) ? "read" : "custom"
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[13px] font-medium text-desk-ink">Permissions</legend>
      <div role="radiogroup" aria-label="Permissions" className="grid grid-cols-3 gap-1 rounded-[10px] bg-desk-subtle p-1">
        {(
          [
            ["full", "Full access", FULL],
            ["read", "Read only", READ_ONLY],
            ["custom", "Custom", value],
          ] as const
        ).map(([id, label, next]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={preset === id}
            onClick={() => onChange(id === "custom" && preset !== "custom" ? { conversations: "write", contacts: "none" } : next)}
            className={cn("h-8 rounded-[8px] text-[12.5px] font-medium text-desk-ink-2 hover:text-desk-ink", preset === id && "bg-desk-surface text-desk-ink shadow-sm")}
          >
            {label}
          </button>
        ))}
      </div>
      {preset === "custom" ? (
        <div className="divide-y divide-desk-line rounded-lg border border-desk-line">
          {RESOURCES.map((resource) => (
            <div key={resource.key} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-desk-ink">{resource.label}</span>
                <span className="block text-[11.5px] text-desk-ink-3">{resource.hint}</span>
              </span>
              <select
                aria-label={`${resource.label} access`}
                className={cn(inputClass, "h-9 w-36")}
                value={value[resource.key]}
                onChange={(event) => onChange({ ...value, [resource.key]: event.target.value as ApiAccess })}
              >
                {(Object.keys(ACCESS_LABELS) as ApiAccess[]).map((access) => (
                  <option key={access} value={access}>
                    {ACCESS_LABELS[access]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[12px] text-desk-ink-3">
          {preset === "full" ? "Can read and change conversations, messages and customers." : "Can read conversations, messages and customers, but not change anything."}
        </p>
      )}
    </fieldset>
  )
}

function RequestLog({ now }: { now: number }) {
  const [errorsOnly, setErrorsOnly] = useState(false)
  const logs = useQuery({
    queryKey: ["api-logs", errorsOnly],
    queryFn: () => api.get<RequestLogRow[]>(`/api/app/api-logs${errorsOnly ? "?errors=1" : ""}`),
    refetchInterval: 15_000,
  })
  const statusTone = (status: number) =>
    status >= 500
      ? "bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300"
      : status >= 400
        ? "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200"
        : "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
  return (
    <SettingsCard
      title="Request log"
      description="Recent requests made with your API keys, kept for 14 days. Quote the request ID when you ask for help with one."
      actions={
        <div className="flex items-center gap-1.5">
          <div role="radiogroup" aria-label="Show" className="flex h-8 gap-0.5 rounded-[9px] bg-desk-subtle p-0.5">
            {[
              [false, "All"],
              [true, "Errors"],
            ].map(([value, label]) => (
              <button
                key={String(label)}
                type="button"
                role="radio"
                aria-checked={errorsOnly === value}
                onClick={() => setErrorsOnly(Boolean(value))}
                className={cn("rounded-[7px] px-2.5 text-[12px] font-medium text-desk-ink-2", errorsOnly === value && "bg-desk-surface text-desk-ink shadow-sm")}
              >
                {String(label)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void logs.refetch()}
            aria-label="Refresh"
            title="Refresh"
            className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"
          >
            <IconRefresh className={cn("size-4", logs.isFetching && "animate-spin")} />
          </button>
        </div>
      }
      bodyClassName={logs.data?.length ? "p-0" : undefined}
    >
      {!logs.data ? (
        <div className="flex justify-center py-6 text-desk-ink-3">
          <IconLoader2 className="size-5 animate-spin" />
        </div>
      ) : logs.data.length === 0 ? (
        <EmptyState
          title={errorsOnly ? "No failed requests" : "No requests yet"}
          body={errorsOnly ? "Requests that fail show up here with the reason." : "Make a request with one of your keys and it shows up here within a few seconds."}
        />
      ) : (
        <ul className="max-h-[420px] divide-y divide-desk-line overflow-y-auto" aria-label="Recent API requests">
          {logs.data.map((entry) => (
            <li key={entry.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-2.5 text-[12.5px]">
              <span className={cn("justify-self-start rounded-md px-1.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums", statusTone(entry.status))}>{entry.status}</span>
              <span className="min-w-0">
                <span className="block truncate font-mono text-[12px] text-desk-ink">
                  <span className="font-semibold">{entry.method}</span> {entry.path}
                </span>
                <span className="block truncate text-[11.5px] text-desk-ink-3">
                  {[entry.errorCode, entry.key?.name, `${entry.durationMs} ms`, entry.ip].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="text-right">
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(entry.requestId)}
                  title="Copy request ID"
                  className="block font-mono text-[11px] text-desk-ink-3 hover:text-desk-ink"
                >
                  {entry.requestId}
                </button>
                <span className="block text-[11px] text-desk-ink-3">{now ? formatRelative(entry.createdAt, now) : ""}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  )
}

interface DeliveryRow {
  id: string
  event: string
  status: "pending" | "delivered" | "failed"
  attempts: number
  responseStatus: number | null
  error: string | null
  createdAt: string
  deliveredAt: string | null
  nextAttemptAt: string | null
}

/** A webhook's recent deliveries, with a way to send any of them again. */
function WebhookDeliveries({ webhookId, now }: { webhookId: string; now: number }) {
  const client = useQueryClient()
  const toast = useToast()
  const resend = useAction()
  const [failedOnly, setFailedOnly] = useState(false)
  const [sending, setSending] = useState<string | null>(null)
  const deliveries = useQuery({
    queryKey: ["webhook-deliveries", webhookId, failedOnly],
    queryFn: () => api.get<DeliveryRow[]>(`/api/app/webhooks/${webhookId}/deliveries${failedOnly ? "?failed=1" : ""}`),
    refetchInterval: 15_000,
  })
  const pill = (delivery: DeliveryRow) =>
    delivery.status === "delivered"
      ? { label: `Delivered${delivery.responseStatus ? ` · ${delivery.responseStatus}` : ""}`, tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" }
      : delivery.status === "failed"
        ? { label: `Failed${delivery.responseStatus ? ` · ${delivery.responseStatus}` : ""}`, tone: "bg-red-50 text-red-700 dark:bg-red-400/10 dark:text-red-300" }
        : { label: delivery.attempts ? "Retrying" : "Sending", tone: "bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200" }

  async function send(delivery: DeliveryRow) {
    setSending(delivery.id)
    const result = await resend.run(() => api.post<DeliveryRow>(`/api/app/webhooks/${webhookId}/deliveries/${delivery.id}/resend`), { refresh: false })
    setSending(null)
    if (!result) return
    void client.invalidateQueries({ queryKey: ["webhook-deliveries", webhookId] })
    if (result.status === "delivered") toast(`Delivered: your endpoint answered ${result.responseStatus}`)
    else toast(`Not delivered: ${result.error ?? "no response"}`, { tone: "error" })
  }

  return (
    <div className="border-t border-desk-line bg-desk-subtle/40 px-5 pt-3 pb-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-[12.5px] font-medium text-desk-ink">Recent deliveries</p>
        <div role="radiogroup" aria-label="Show deliveries" className="flex h-7 gap-0.5 rounded-[8px] bg-desk-subtle p-0.5">
          {[
            [false, "All"],
            [true, "Not delivered"],
          ].map(([value, label]) => (
            <button
              key={String(label)}
              type="button"
              role="radio"
              aria-checked={failedOnly === value}
              onClick={() => setFailedOnly(Boolean(value))}
              className={cn("rounded-[6px] px-2 text-[11.5px] font-medium text-desk-ink-2", failedOnly === value && "bg-desk-surface text-desk-ink shadow-sm")}
            >
              {String(label)}
            </button>
          ))}
        </div>
      </div>
      {!deliveries.data ? (
        <div className="flex justify-center py-4 text-desk-ink-3">
          <IconLoader2 className="size-4 animate-spin" />
        </div>
      ) : deliveries.data.length === 0 ? (
        <p className="py-3 text-[12.5px] text-desk-ink-3">
          {failedOnly ? "Everything sent in the last 30 days went through." : "Nothing sent in the last 30 days. Use Send test to try your endpoint."}
        </p>
      ) : (
        <ul className="max-h-[320px] divide-y divide-desk-line overflow-y-auto rounded-lg border border-desk-line bg-desk-surface" aria-label="Recent deliveries">
          {deliveries.data.map((delivery) => {
            const status = pill(delivery)
            return (
              <li key={delivery.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[12.5px]">
                <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap", status.tone)}>{status.label}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-desk-ink">{deliveryLabel(delivery.event)}</span>
                  <span className="block truncate text-[11.5px] text-desk-ink-3">
                    {[
                      now ? formatRelative(delivery.createdAt, now) : null,
                      `${delivery.attempts} ${delivery.attempts === 1 ? "attempt" : "attempts"}`,
                      delivery.status !== "delivered" ? delivery.error : null,
                      delivery.nextAttemptAt && now ? `next try ${formatUntil(delivery.nextAttemptAt, now)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(delivery.id)}
                  title="Copy delivery ID (the X-RelayDesk-Delivery header)"
                  className="hidden font-mono text-[11px] text-desk-ink-3 hover:text-desk-ink sm:block"
                >
                  {delivery.id.slice(0, 8)}
                </button>
                <button type="button" disabled={sending === delivery.id} onClick={() => void send(delivery)} className={cn(smallButton, "disabled:opacity-60")}>
                  {sending === delivery.id ? <IconLoader2 className="size-3.5 animate-spin" /> : <IconSend className="size-3.5" />} Resend
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function DeveloperSettings({ keys, webhooks, baseUrl }: { keys: ApiKeyRow[]; webhooks: WebhookRow[]; baseUrl: string }) {
  const action = useAction()
  const demo = useDesk().workspace.demo
  const now = useNow()
  const client = useQueryClient()
  const [editing, setEditing] = useState<{ id: string | null; name: string; permissions: ApiKeyPermissions; expiresInDays: string } | null>(null)
  const [rolling, setRolling] = useState<{ key: ApiKeyRow; keepOldForHours: number } | null>(null)
  const [secret, setSecret] = useState<{ title: string; value: string; note: string; example?: string } | null>(null)
  const [hook, setHook] = useState<WebhookRow | null>(null)
  const [rollingHook, setRollingHook] = useState<{ hook: WebhookRow; keepOld: boolean } | null>(null)
  const [deliveriesFor, setDeliveriesFor] = useState<string | null>(null)

  const showKey = (title: string, token: string) =>
    setSecret({
      title,
      value: token,
      note: "Copy it now and keep it somewhere safe, like your server's environment variables. We only store a hash, so we can't show it again.",
      example: `curl ${baseUrl}/api/v1 \\\n  -H "Authorization: Bearer ${token}"`,
    })

  async function saveKey() {
    if (!editing) return
    const body = editing.id
      ? { name: editing.name, permissions: editing.permissions }
      : { name: editing.name, permissions: editing.permissions, expiresInDays: editing.expiresInDays ? Number(editing.expiresInDays) : null }
    // Editing returns the key; creating also returns its secret, once.
    const result = await action.run(
      () => (editing.id ? api.patch<{ token?: string }>(`/api/app/api-keys/${editing.id}`, body) : api.post<{ token?: string }>("/api/app/api-keys", body)),
      { success: editing.id ? "Key updated" : "Key created" }
    )
    if (!result) return
    setEditing(null)
    if (result.token) showKey("Your new API key", result.token)
  }

  async function rollKey() {
    if (!rolling) return
    const result = await action.run(() => api.post<{ token: string }>(`/api/app/api-keys/${rolling.key.id}/roll`, { keepOldForHours: rolling.keepOldForHours }), {
      success: "Key rolled",
    })
    if (!result) return
    setRolling(null)
    showKey("Your rolled API key", result.token)
    void client.invalidateQueries({ queryKey: ["api-logs"] })
  }

  async function rollHookSecret() {
    if (!rollingHook) return
    const result = await action.run(() => api.post<{ secret: string }>(`/api/app/webhooks/${rollingHook.hook.id}/roll-secret`, { keepOldForHours: rollingHook.keepOld ? 24 : 0 }), {
      success: "Signing secret rolled",
    })
    if (!result) return
    setRollingHook(null)
    setSecret({
      title: "New signing secret",
      value: result.secret,
      note: rollingHook.keepOld
        ? "Deliveries carry signatures for the old and new secrets for the next 24 hours. Update your endpoint before then. Copy it now: we can't show it again."
        : "Deliveries are signed with this secret only, from now on. Copy it now: we can't show it again.",
    })
  }

  return (
    <>
      <SettingsCard
        title="API keys"
        description="Secret keys let your own servers read and update conversations and customers through the REST API. Keep them on your server, never in web pages or apps."
        actions={
          <div className="flex items-center gap-2">
            <a href="/docs/api/authentication" target="_blank" rel="noreferrer" className={cn(smallButton, "hidden sm:inline-flex")}>
              <IconBook2 className="size-4" /> Docs
            </a>
            <Button
              type="button"
              onClick={() => setEditing({ id: null, name: "", permissions: FULL, expiresInDays: "" })}
              className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}
            >
              <IconPlus className="size-4" />
              New key
            </Button>
          </div>
        }
      >
        {keys.length ? (
          <ul className="-mx-5 -mt-5 mb-5 divide-y divide-desk-line border-b border-desk-line" aria-label="API keys">
            {keys.map((apiKey) => {
              const ended = now > 0 && apiKey.expiresAt !== null && new Date(apiKey.expiresAt).getTime() <= now
              return (
                <li key={apiKey.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-desk-subtle text-desk-ink-2">
                    <IconKey className="size-[18px]" stroke={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[14px] font-semibold text-desk-ink">{apiKey.name}</span>
                      <span className="rounded-full bg-desk-subtle px-2 py-0.5 text-[11px] font-semibold text-desk-ink-2">{accessSummary(apiKey.permissions)}</span>
                      <KeyStatus apiKey={apiKey} now={now} />
                    </span>
                    <span className="mt-0.5 block text-[12px] text-desk-ink-3">
                      <code className="font-mono">
                        {apiKey.prefix}…{apiKey.lastFour ?? ""}
                      </code>{" "}
                      · created by {apiKey.createdBy ?? "a former teammate"} ·{" "}
                      {apiKey.lastUsedAt && now ? `last used ${formatRelative(apiKey.lastUsedAt, now)}${apiKey.lastUsedIp ? ` from ${apiKey.lastUsedIp}` : ""}` : "never used"}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    {!apiKey.replacedBy && !ended ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditing({ id: apiKey.id, name: apiKey.name, permissions: apiKey.permissions, expiresInDays: "" })}
                          className={smallButton}
                        >
                          <IconPencil className="size-3.5" /> Edit
                        </button>
                        <button type="button" onClick={() => setRolling({ key: apiKey, keepOldForHours: 24 })} className={smallButton}>
                          <IconRotateClockwise className="size-3.5" /> Roll
                        </button>
                      </>
                    ) : null}
                    <ConfirmButton
                      label={apiKey.replacedBy || ended ? "Remove" : "Revoke"}
                      title={`${apiKey.replacedBy || ended ? "Remove" : "Revoke"} “${apiKey.name}”?`}
                      description={ended ? "It already doesn't work; this just removes it from the list." : "Anything still using this key stops working straight away."}
                      confirmLabel={apiKey.replacedBy || ended ? "Remove" : "Revoke"}
                      onConfirm={() => action.run(() => api.delete(`/api/app/api-keys/${apiKey.id}`), { success: ended ? "Key removed" : "Key revoked" })}
                    />
                  </span>
                </li>
              )
            })}
          </ul>
        ) : null}
        <div className="space-y-2 text-[13px] text-desk-ink-2">
          <p>
            Send a key as a bearer token. Base URL: <code className="rounded bg-desk-subtle px-1 font-mono text-[12px]">{baseUrl}/api/v1</code>
          </p>
          <pre className="overflow-x-auto rounded-lg bg-desk-subtle p-3 font-mono text-[12px] leading-relaxed text-desk-ink">{`curl ${baseUrl}/api/v1/conversations?status=open \\
  -H "Authorization: Bearer rdk_…"

curl -X POST ${baseUrl}/api/v1/conversations/42/messages \\
  -H "Authorization: Bearer rdk_…" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -d '{"body":"Your order shipped today!"}'`}</pre>
          <p className="text-[12.5px] text-desk-ink-3">
            Each key can make 300 requests a minute. Responses carry a Request-Id header and rate limit headers.{" "}
            <a href="/docs/api" target="_blank" rel="noreferrer" className={docsLink}>
              API reference <IconExternalLink className="size-3.5" />
            </a>
          </p>
        </div>
      </SettingsCard>

      <RequestLog now={now} />

      <SettingsCard
        title="Webhooks"
        description="We POST a signed JSON event to your URL when things happen. Failed deliveries are retried with backoff for about two days."
        actions={
          demo ? null : (
            <Button
              type="button"
              onClick={() =>
                setHook({
                  id: "",
                  url: "",
                  description: "",
                  events: ["conversation_created", "message_created"],
                  enabled: true,
                  lastStatus: null,
                  lastError: null,
                  lastDeliveredAt: null,
                  previousSecretExpiresAt: null,
                })
              }
              className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}
            >
              <IconPlus className="size-4" />
              New webhook
            </Button>
          )
        }
      >
        {webhooks.length === 0 ? (
          demo ? (
            <DemoNote>Webhooks are turned off in the demo because they send data to other servers. Create your own workspace to try them.</DemoNote>
          ) : (
            <EmptyState title="No webhooks" body="Use one to update your CRM, post to Slack, or start a workflow when a conversation arrives or closes." />
          )
        ) : (
          <ul className="-m-5 divide-y divide-desk-line" aria-label="Webhooks">
            {webhooks.map((webhook) => (
              <li key={webhook.id}>
                <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[13px] text-desk-ink">{webhook.url}</span>
                    <span className="block truncate text-[12px] text-desk-ink-3">
                      {webhook.enabled ? "" : "Off · "}
                      {webhook.events.map((event) => EVENT_LABELS[event] ?? event).join(", ")}
                      {webhook.lastDeliveredAt && now ? ` · last delivered ${formatRelative(webhook.lastDeliveredAt, now)}` : ""}
                    </span>
                    {webhook.previousSecretExpiresAt && now ? (
                      <span className="block truncate text-[12px] text-amber-700 dark:text-amber-300">
                        The old signing secret still works for {formatUntil(webhook.previousSecretExpiresAt, now).replace(/^in /, "")}
                      </span>
                    ) : null}
                    {webhook.lastError ? <span className="block truncate text-[12px] text-red-600 dark:text-red-400">Last attempt: {webhook.lastError}</span> : null}
                  </span>
                  <button
                    type="button"
                    aria-expanded={deliveriesFor === webhook.id}
                    onClick={() => setDeliveriesFor(deliveriesFor === webhook.id ? null : webhook.id)}
                    className={smallButton}
                  >
                    Deliveries <IconChevronDown className={cn("size-3.5 transition-transform", deliveriesFor === webhook.id && "rotate-180")} />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await action.run(() => api.post(`/api/app/webhooks/${webhook.id}`), { success: "Test event delivered" })
                      void client.invalidateQueries({ queryKey: ["webhook-deliveries", webhook.id] })
                    }}
                    className={smallButton}
                  >
                    <IconSend className="size-3.5" /> Send test
                  </button>
                  <button type="button" onClick={() => setRollingHook({ hook: webhook, keepOld: true })} className={smallButton}>
                    <IconRotateClockwise className="size-3.5" /> Roll secret
                  </button>
                  <button
                    type="button"
                    aria-label="Edit webhook"
                    onClick={() => setHook(webhook)}
                    className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"
                  >
                    <IconPencil className="size-4" />
                  </button>
                  <ConfirmButton
                    variant="icon"
                    label={<IconTrash className="size-4" />}
                    title="Delete this webhook?"
                    description="Events stop being sent to it."
                    onConfirm={() => action.run(() => api.delete(`/api/app/webhooks/${webhook.id}`), { success: "Webhook deleted" })}
                  />
                </div>
                {deliveriesFor === webhook.id ? <WebhookDeliveries webhookId={webhook.id} now={now} /> : null}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-5 text-[13px] text-desk-ink-2">
          Every delivery is signed. Check <code className="font-mono text-[12px]">X-RelayDesk-Signature</code> before trusting it: it&apos;s{" "}
          <code className="font-mono text-[12px]">sha256=</code> plus the hex HMAC-SHA256 of <code className="font-mono text-[12px]">timestamp.body</code>, keyed with the signing
          secret.{" "}
          <a href="/docs/webhooks/signatures" target="_blank" rel="noreferrer" className={docsLink}>
            Verification code <IconExternalLink className="size-3.5" />
          </a>
        </p>
      </SettingsCard>

      {editing ? (
        <Dialog open onOpenChange={(value) => !value && setEditing(null)}>
          <DialogContent className="gap-4 p-5 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-base">{editing.id ? "Edit API key" : "New API key"}</DialogTitle>
              <DialogDescription>
                {editing.id
                  ? "Changes apply to the key's next request."
                  : "Name it after what will use it, so you know what breaks if you revoke it. Give it only the access it needs."}
              </DialogDescription>
            </DialogHeader>
            <form
              id="key-form"
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                void saveKey()
              }}
            >
              <Field label="Name" error={action.fields.name}>
                <input
                  className={inputClass}
                  required
                  maxLength={60}
                  value={editing.name}
                  onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  placeholder="Shop backend"
                  autoFocus
                />
              </Field>
              <PermissionsField value={editing.permissions} onChange={(permissions) => setEditing({ ...editing, permissions })} />
              {action.fields.permissions ? <p className="-mt-2 text-[12px] text-red-600 dark:text-red-400">{action.fields.permissions}</p> : null}
              {!editing.id ? (
                <Field label="Expires" hint="A key without an expiry works until you revoke it. Expiring keys limit the damage if one leaks; roll them before they run out.">
                  <select className={inputClass} value={editing.expiresInDays} onChange={(event) => setEditing({ ...editing, expiresInDays: event.target.value })}>
                    {EXPIRY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </form>
            <DialogFooter className="-mx-5 -mb-5 p-4">
              <Button variant="outline" type="button" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" form="key-form" disabled={action.pending} className={primaryButton}>
                {action.pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
                {editing.id ? "Save key" : "Create key"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {rolling ? (
        <Dialog open onOpenChange={(value) => !value && setRolling(null)}>
          <DialogContent className="gap-4 p-5 sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">Roll “{rolling.key.name}”?</DialogTitle>
              <DialogDescription>
                You get a new secret with the same name and permissions. Keep the old one working long enough to deploy the new one; roll straight away if the old one may have
                leaked.
              </DialogDescription>
            </DialogHeader>
            <Field label="Keep the old key working for">
              <select className={inputClass} value={rolling.keepOldForHours} onChange={(event) => setRolling({ ...rolling, keepOldForHours: Number(event.target.value) })}>
                {GRACE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <DialogFooter className="-mx-5 -mb-5 p-4">
              <Button variant="outline" type="button" onClick={() => setRolling(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={action.pending} onClick={() => void rollKey()} className={primaryButton}>
                {action.pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Roll key
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {rollingHook ? (
        <Dialog open onOpenChange={(value) => !value && setRollingHook(null)}>
          <DialogContent className="gap-4 p-5 sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">Roll the signing secret?</DialogTitle>
              <DialogDescription className="break-all">{rollingHook.hook.url}</DialogDescription>
            </DialogHeader>
            <Toggle
              checked={rollingHook.keepOld}
              onChange={(keepOld) => setRollingHook({ ...rollingHook, keepOld })}
              label="Keep accepting the old secret for 24 hours"
              hint="Until then, deliveries also carry the old secret's signature, in X-RelayDesk-Signature-Previous. Endpoints that check it, like the examples in our docs, keep working while you deploy the new secret."
            />
            <DialogFooter className="-mx-5 -mb-5 p-4">
              <Button variant="outline" type="button" onClick={() => setRollingHook(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={action.pending} onClick={() => void rollHookSecret()} className={primaryButton}>
                {action.pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Roll secret
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {hook ? (
        <Dialog open onOpenChange={(value) => !value && setHook(null)}>
          <DialogContent className="gap-4 p-5 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-base">{hook.id ? "Edit webhook" : "New webhook"}</DialogTitle>
            </DialogHeader>
            <form
              id="hook-form"
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault()
                const body = { url: hook.url, description: hook.description, events: hook.events, enabled: hook.enabled }
                const result = await action.run(
                  () => (hook.id ? api.patch<{ secret: null }>(`/api/app/webhooks/${hook.id}`, body) : api.post<{ secret: string | null }>("/api/app/webhooks", body)),
                  {
                    success: "Webhook saved",
                  }
                )
                if (result) {
                  setHook(null)
                  if (result.secret) setSecret({ title: "Signing secret", value: result.secret, note: "Use it to check our signatures. Copy it now: we can't show it again." })
                }
              }}
            >
              <Field label="URL" error={action.fields.url}>
                <input
                  className={inputClass}
                  required
                  type="url"
                  value={hook.url}
                  onChange={(event) => setHook({ ...hook, url: event.target.value })}
                  placeholder="https://example.com/hooks/relaydesk"
                  autoFocus
                />
              </Field>
              <Field label="Description" optional>
                <input className={inputClass} value={hook.description} onChange={(event) => setHook({ ...hook, description: event.target.value })} />
              </Field>
              <fieldset>
                <legend className="mb-2 text-[13px] font-medium text-desk-ink">Events</legend>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {Object.entries(EVENT_LABELS).map(([event, label]) => (
                    <label key={event} className="flex items-center gap-2 text-[13.5px] text-desk-ink">
                      <input
                        type="checkbox"
                        className="size-4 accent-[#f2a428]"
                        checked={hook.events.includes(event)}
                        onChange={(change) => setHook({ ...hook, events: change.target.checked ? [...hook.events, event] : hook.events.filter((item) => item !== event) })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Toggle checked={hook.enabled} onChange={(enabled) => setHook({ ...hook, enabled })} label="Send events" />
            </form>
            <DialogFooter className="-mx-5 -mb-5 p-4">
              <Button variant="outline" type="button" onClick={() => setHook(null)}>
                Cancel
              </Button>
              <Button type="submit" form="hook-form" disabled={action.pending} className={primaryButton}>
                Save webhook
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog open={Boolean(secret)} onOpenChange={(value) => !value && setSecret(null)}>
        <DialogContent className="gap-4 p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">{secret?.title}</DialogTitle>
            <DialogDescription>{secret?.note}</DialogDescription>
          </DialogHeader>
          {secret ? <CopyField value={secret.value} /> : null}
          {secret?.example ? (
            <div className="grid gap-1.5">
              <span className="text-[12.5px] font-medium text-desk-ink-2">Try it</span>
              <CopyField value={secret.example} multiline />
            </div>
          ) : null}
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button type="button" onClick={() => setSecret(null)} className={primaryButton}>
              I&apos;ve saved it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
