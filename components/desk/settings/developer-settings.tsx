"use client"

import { useState } from "react"
import { IconLoader2, IconPencil, IconPlus, IconSend, IconTrash } from "@tabler/icons-react"

import { api } from "@/lib/client/api"
import { formatDuration, formatRelative } from "@/lib/client/format"
import { useNow } from "@/components/desk/parts"
import { ConfirmButton, CopyField, EmptyState, Field, inputClass, primaryButton, SettingsCard, Toggle, useAction } from "@/components/desk/settings/ui"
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
      <input type="number" min={1} className={cn(inputClass, "w-24")} value={value.amount} placeholder="—" onChange={(event) => onChange({ ...value, amount: event.target.value })} />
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
  const [editing, setEditing] = useState<null | { id: string; name: string; description: string; first: { amount: string; unit: Unit }; next: { amount: string; unit: Unit }; resolution: { amount: string; unit: Unit }; businessHoursOnly: boolean }>(null)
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
                      {policy.id === defaultPolicyId ? <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800 dark:bg-brand-400/15 dark:text-brand-300">Default</span> : null}
                      {policy.description ? <span className="block text-[12px] text-desk-ink-3">{policy.description}</span> : null}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.firstResponseMinutes)}</td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.nextResponseMinutes)}</td>
                    <td className="px-3 py-3 tabular-nums">{target(policy.resolutionMinutes)}</td>
                    <td className="px-3 py-3 text-desk-ink-2">{policy.businessHoursOnly ? "Business hours" : "24/7"}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button type="button" aria-label={`Edit ${policy.name}`} onClick={() => open(policy)} className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink">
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
                const done = await action.run(() => (editing.id ? api.patch(`/api/app/sla-policies/${editing.id}`, body) : api.post("/api/app/sla-policies", body)), { success: "Policy saved" })
                if (done) setEditing(null)
              }}
            >
              <Field label="Name" error={action.fields.name}>
                <input className={inputClass} required value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Standard" autoFocus />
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
              <Toggle checked={editing.businessHoursOnly} onChange={(businessHoursOnly) => setEditing({ ...editing, businessHoursOnly })} label="Only count business hours" hint="Nights and weekends don't use up the time." />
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

export interface ApiKeyRow {
  id: string
  name: string
  prefix: string
  createdBy: string | null
  createdAt: string
  lastUsedAt: string | null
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

const API_ENDPOINTS: [string, string][] = [
  ["GET /", "Your workspace, with the ids of its inboxes, teammates, teams and labels."],
  ["GET /conversations", "Filter with status, inbox, team, label, priority or q. Paged with page and pageSize."],
  ["POST /conversations", "Start one: inboxId, to, subject and body for email, or a template for WhatsApp. Send direction: \"incoming\" with from to log a message a customer sent you elsewhere, like a contact form."],
  ["GET /conversations/:id", "By id or by number (42 for #42)."],
  ["PATCH /conversations/:id", "status, snoozedUntil, priority, assigneeId, teamId, or labels (names)."],
  ["GET /conversations/:id/messages", "The latest messages. Pass before=<message id> for older ones."],
  ["POST /conversations/:id/messages", "Reply with body. Set private: true for a note, or status: \"resolved\" to close it in the same step."],
  ["GET /contacts", "Search with q. Paged like conversations."],
  ["POST /contacts", "name, plus email, phone, company, location or identifier (your own unique ID for them)."],
  ["GET · PATCH · DELETE /contacts/:id", "Read, update or delete a customer (deleting removes their conversations)."],
]

export function DeveloperSettings({ keys, webhooks, baseUrl }: { keys: ApiKeyRow[]; webhooks: WebhookRow[]; baseUrl: string }) {
  const action = useAction()
  const now = useNow()
  const [keyName, setKeyName] = useState("")
  const [creatingKey, setCreatingKey] = useState(false)
  const [secret, setSecret] = useState<{ title: string; value: string; note: string } | null>(null)
  const [hook, setHook] = useState<WebhookRow | null>(null)

  return (
    <>
      <SettingsCard
        title="API keys"
        description="Let your own systems read and update conversations and customers through the REST API."
        actions={
          <Button type="button" onClick={() => setCreatingKey(true)} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
            <IconPlus className="size-4" />
            New key
          </Button>
        }
      >
        {keys.length ? (
          <ul className="-mx-5 -mt-5 mb-5 divide-y divide-desk-line border-b border-desk-line">
            {keys.map((key) => (
              <li key={key.id} className="flex items-center gap-4 px-5 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-desk-ink">{key.name}</span>
                  <span className="block text-[12px] text-desk-ink-3">
                    <code className="font-mono">{key.prefix}…</code> · created by {key.createdBy ?? "a former teammate"} ·{" "}
                    {key.lastUsedAt && now ? `last used ${formatRelative(key.lastUsedAt, now)}` : "never used"}
                  </span>
                </span>
                <ConfirmButton
                  label="Revoke"
                  title={`Revoke “${key.name}”?`}
                  description="Anything using this key stops working straight away."
                  confirmLabel="Revoke"
                  onConfirm={() => action.run(() => api.delete(`/api/app/api-keys/${key.id}`), { success: "Key revoked" })}
                />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="space-y-2 text-[13px] text-desk-ink-2">
          <p>
            Send the key as a bearer token. Base URL: <code className="rounded bg-desk-subtle px-1 font-mono text-[12px]">{baseUrl}/api/v1</code>
          </p>
          <pre className="overflow-x-auto rounded-lg bg-desk-subtle p-3 font-mono text-[12px] leading-relaxed text-desk-ink">{`curl ${baseUrl}/api/v1/conversations?status=open \\
  -H "Authorization: Bearer rdk_…"

curl -X POST ${baseUrl}/api/v1/conversations/42/messages \\
  -H "Authorization: Bearer rdk_…" -H "Content-Type: application/json" \\
  -d '{"body":"Your order shipped today!"}'`}</pre>
          <details>
            <summary className="cursor-pointer font-medium text-desk-ink">All endpoints</summary>
            <dl className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,15rem)_1fr]">
              {API_ENDPOINTS.map(([endpoint, help]) => (
                <div key={endpoint} className="contents">
                  <dt>
                    <code className="font-mono text-[12px] text-desk-ink">{endpoint}</code>
                  </dt>
                  <dd>{help}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3">
              Add <code className="font-mono text-[12px]">authorId</code> (a teammate&apos;s id) to reply or make changes as that person; they need access to the conversation&apos;s
              inbox. Without it, replies show as sent via API with the key&apos;s name. Each key can make 300 requests a minute.
            </p>
          </details>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Webhooks"
        description="We POST a JSON event to your URL when things happen. Failed deliveries are retried with backoff for about a day."
        actions={
          <Button type="button" onClick={() => setHook({ id: "", url: "", description: "", events: ["conversation_created", "message_created"], enabled: true, lastStatus: null, lastError: null, lastDeliveredAt: null })} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
            <IconPlus className="size-4" />
            New webhook
          </Button>
        }
      >
        {webhooks.length === 0 ? (
          <EmptyState title="No webhooks" body="Use one to update your CRM, post to Slack, or start a workflow when a conversation arrives or closes." />
        ) : (
          <ul className="-m-5 divide-y divide-desk-line">
            {webhooks.map((webhook) => (
              <li key={webhook.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[13px] text-desk-ink">{webhook.url}</span>
                  <span className="block truncate text-[12px] text-desk-ink-3">
                    {webhook.enabled ? "" : "Off · "}
                    {webhook.events.map((event) => EVENT_LABELS[event] ?? event).join(", ")}
                    {webhook.lastDeliveredAt && now ? ` · last delivered ${formatRelative(webhook.lastDeliveredAt, now)}` : ""}
                  </span>
                  {webhook.lastError ? <span className="block truncate text-[12px] text-red-600 dark:text-red-400">Last attempt: {webhook.lastError}</span> : null}
                </span>
                <button
                  type="button"
                  onClick={() => void action.run(() => api.post(`/api/app/webhooks/${webhook.id}`), { success: "Test event delivered" })}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
                >
                  <IconSend className="size-3.5" /> Send test
                </button>
                <button type="button" aria-label="Edit webhook" onClick={() => setHook(webhook)} className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink">
                  <IconPencil className="size-4" />
                </button>
                <ConfirmButton
                  variant="icon"
                  label={<IconTrash className="size-4" />}
                  title="Delete this webhook?"
                  description="Events stop being sent to it."
                  onConfirm={() => action.run(() => api.delete(`/api/app/webhooks/${webhook.id}`), { success: "Webhook deleted" })}
                />
              </li>
            ))}
          </ul>
        )}
        <details className="mt-5 text-[13px] text-desk-ink-2">
          <summary className="cursor-pointer font-medium text-desk-ink">Checking that a request came from RelayDesk</summary>
          <p className="mt-2">
            Each request has <code className="font-mono text-[12px]">X-RelayDesk-Timestamp</code> and <code className="font-mono text-[12px]">X-RelayDesk-Signature</code> headers. The signature is{" "}
            <code className="font-mono text-[12px]">sha256=</code> followed by the hex HMAC-SHA256 of <code className="font-mono text-[12px]">timestamp + &quot;.&quot; + raw body</code>, keyed with the
            webhook&apos;s signing secret. Reject requests older than five minutes.
          </p>
        </details>
      </SettingsCard>

      <Dialog open={creatingKey} onOpenChange={setCreatingKey}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">New API key</DialogTitle>
            <DialogDescription>Name it after what will use it, so you know what breaks if you revoke it.</DialogDescription>
          </DialogHeader>
          <form
            id="key-form"
            onSubmit={async (event) => {
              event.preventDefault()
              const created = await action.run(() => api.post<{ token: string }>("/api/app/api-keys", { name: keyName }), { success: "Key created" })
              if (created) {
                setCreatingKey(false)
                setKeyName("")
                setSecret({ title: "Your new API key", value: created.token, note: "Copy it now: for your security we can't show it again." })
              }
            }}
          >
            <Field label="Name" error={action.fields.name}>
              <input className={inputClass} required value={keyName} onChange={(event) => setKeyName(event.target.value)} placeholder="Shop backend" autoFocus />
            </Field>
          </form>
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button variant="outline" onClick={() => setCreatingKey(false)}>
              Cancel
            </Button>
            <Button type="submit" form="key-form" disabled={action.pending} className={primaryButton}>
              Create key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                const result = await action.run(() => (hook.id ? api.patch<{ secret: null }>(`/api/app/webhooks/${hook.id}`, body) : api.post<{ secret: string | null }>("/api/app/webhooks", body)), {
                  success: "Webhook saved",
                })
                if (result) {
                  setHook(null)
                  if (result.secret) setSecret({ title: "Signing secret", value: result.secret, note: "Use it to check our signatures. Copy it now: we can't show it again." })
                }
              }}
            >
              <Field label="URL" error={action.fields.url}>
                <input className={inputClass} required type="url" value={hook.url} onChange={(event) => setHook({ ...hook, url: event.target.value })} placeholder="https://example.com/hooks/relaydesk" autoFocus />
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
        </DialogContent>
      </Dialog>
    </>
  )
}
