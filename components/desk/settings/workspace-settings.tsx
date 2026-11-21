"use client"

import { useMemo, useState } from "react"

import type { DaySchedule, WorkspaceSettings } from "@/lib/shared/types"
import { api } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { Field, inputClass, SaveButton, SettingsCard, textareaClass, Toggle, useAction } from "@/components/desk/settings/ui"
import { cn } from "@/lib/utils"

interface WorkspaceProps {
  name: string
  timezone: string
  settings: WorkspaceSettings
  slaPolicies: { id: string; name: string }[]
}

function timezones() {
  try {
    return Intl.supportedValuesOf("timeZone")
  } catch {
    return ["UTC", "Africa/Nairobi", "Africa/Lagos", "Europe/London", "America/New_York"]
  }
}

export function WorkspaceGeneral({ name, timezone, settings, slaPolicies }: WorkspaceProps) {
  const [values, setValues] = useState({
    name,
    timezone,
    autoAssign: settings.autoAssign,
    csat: settings.csat,
    autoResolve: settings.autoResolve,
    defaultSlaPolicyId: settings.defaultSlaPolicyId,
  })
  const zones = useMemo(() => timezones(), [])
  const { run, pending, fields } = useAction()
  const demo = useDesk().workspace.demo

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run(
          () =>
            api.patch("/api/app/workspace", {
              name: values.name,
              timezone: values.timezone,
              settings: { autoAssign: values.autoAssign, csat: values.csat, autoResolve: values.autoResolve, defaultSlaPolicyId: values.defaultSlaPolicyId },
            }),
          { success: "Workspace settings saved" }
        )
      }}
    >
      <SettingsCard title="Workspace" description="Shown to your team and in emails to customers.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Workspace name" error={fields.name} hint={demo ? "The demo workspace keeps its name." : undefined}>
            <input className={inputClass} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} required maxLength={60} disabled={demo} />
          </Field>
          <Field label="Time zone" hint="Business hours, reports and dates use this." error={fields.timezone}>
            <select className={inputClass} value={values.timezone} onChange={(event) => setValues({ ...values, timezone: event.target.value })}>
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title="Assignment" description="New conversations go to the next available teammate, in turn.">
        <div className="space-y-4">
          <Toggle
            checked={values.autoAssign.enabled}
            onChange={(enabled) => setValues({ ...values, autoAssign: { ...values.autoAssign, enabled } })}
            label="Assign new conversations automatically"
            hint="Only to people who are online and in that inbox. If nobody is, the conversation waits in Unassigned. You can turn this off per inbox."
          />
          <Field label="Most open conversations per person" optional hint="Leave empty for no limit. People at the limit are skipped.">
            <input
              type="number"
              min={1}
              max={500}
              className={cn(inputClass, "max-w-[180px]")}
              value={values.autoAssign.maxOpenPerAgent ?? ""}
              disabled={!values.autoAssign.enabled}
              onChange={(event) => setValues({ ...values, autoAssign: { ...values.autoAssign, maxOpenPerAgent: event.target.value ? Number(event.target.value) : null } })}
            />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title="Satisfaction surveys" description="Ask customers to rate the help they got, after a conversation is resolved.">
        <div className="space-y-4">
          <Toggle
            checked={values.csat.enabled}
            onChange={(enabled) => setValues({ ...values, csat: { ...values.csat, enabled } })}
            label="Send a survey when a conversation is resolved"
            hint="Website chat shows it inline; other channels get a short link. Sent once per conversation, never to blocked customers."
          />
          <Field label="Question">
            <input
              className={inputClass}
              value={values.csat.question}
              disabled={!values.csat.enabled}
              maxLength={200}
              onChange={(event) => setValues({ ...values, csat: { ...values.csat, question: event.target.value } })}
            />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard title="Auto-resolve" description="Close conversations that have gone quiet, so queues stay current.">
        <div className="space-y-4">
          <Toggle
            checked={values.autoResolve.enabled}
            onChange={(enabled) => setValues({ ...values, autoResolve: { ...values.autoResolve, enabled } })}
            label="Resolve open conversations with no activity"
            hint="Only conversations where your team spoke last; a customer reply reopens them."
          />
          <div className="grid gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
            <Field label="After (hours)">
              <input
                type="number"
                min={1}
                max={2160}
                className={inputClass}
                disabled={!values.autoResolve.enabled}
                value={values.autoResolve.afterHours}
                onChange={(event) => setValues({ ...values, autoResolve: { ...values.autoResolve, afterHours: Number(event.target.value) || 1 } })}
              />
            </Field>
            <Field label="Closing message" optional hint="Sent to the customer when it closes. Leave empty to close quietly.">
              <input
                className={inputClass}
                disabled={!values.autoResolve.enabled}
                maxLength={1000}
                value={values.autoResolve.message}
                onChange={(event) => setValues({ ...values, autoResolve: { ...values.autoResolve, message: event.target.value } })}
              />
            </Field>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Default SLA policy" description="Response targets for every new conversation. Automation rules can apply others.">
        <Field label="Policy">
          <select
            className={cn(inputClass, "max-w-sm")}
            value={values.defaultSlaPolicyId ?? ""}
            onChange={(event) => setValues({ ...values, defaultSlaPolicyId: event.target.value || null })}
          >
            <option value="">None</option>
            {slaPolicies.map((policy) => (
              <option key={policy.id} value={policy.id}>
                {policy.name}
              </option>
            ))}
          </select>
        </Field>
      </SettingsCard>

      <SaveButton pending={pending} />
    </form>
  )
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

export function BusinessHoursSettings({ settings, timezone }: { settings: WorkspaceSettings; timezone: string }) {
  const [hours, setHours] = useState(settings.businessHours)
  const [away, setAway] = useState(settings.awayMessage)
  const [greeting, setGreeting] = useState(settings.greeting)
  const { run, pending } = useAction()
  // Monday first, as most teams think of their week.
  const order = [1, 2, 3, 4, 5, 6, 0]
  const setDay = (day: number, patch: Partial<DaySchedule>) =>
    setHours((current) => ({ ...current, days: current.days.map((entry) => (entry.day === day ? { ...entry, ...patch } : entry)) }))

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        void run(() => api.patch("/api/app/workspace", { settings: { businessHours: hours, awayMessage: away, greeting } }), { success: "Business hours saved" })
      }}
    >
      <SettingsCard title="Business hours" description={`When your team is around, in ${timezone.replaceAll("_", " ")} time. Used for away messages, the website chat and business-hours reports.`}>
        <div className="space-y-4">
          <Toggle checked={hours.enabled} onChange={(enabled) => setHours({ ...hours, enabled })} label="We keep set hours" hint="Off means you're treated as always open." />
          <div className={cn("divide-y divide-desk-line rounded-lg border border-desk-line", !hours.enabled && "opacity-50")}>
            {order.map((day) => {
              const entry = hours.days.find((item) => item.day === day)!
              return (
                <div key={day} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <label className="flex w-36 items-center gap-2.5 text-[14px] font-medium text-desk-ink">
                    <input
                      type="checkbox"
                      checked={entry.open}
                      disabled={!hours.enabled}
                      onChange={(event) => setDay(day, { open: event.target.checked })}
                      className="size-4 accent-[#f2a428]"
                    />
                    {DAY_NAMES[day]}
                  </label>
                  {entry.open ? (
                    <span className="flex items-center gap-2 text-[13px] text-desk-ink-2">
                      <input type="time" value={entry.start} disabled={!hours.enabled} onChange={(event) => setDay(day, { start: event.target.value })} className={cn(inputClass, "h-9 w-[120px]")} />
                      to
                      <input type="time" value={entry.end} disabled={!hours.enabled} onChange={(event) => setDay(day, { end: event.target.value })} className={cn(inputClass, "h-9 w-[120px]")} />
                    </span>
                  ) : (
                    <span className="text-[13px] text-desk-ink-3">Closed</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </SettingsCard>

      <SettingsCard title="Away message" description="An automatic reply when someone writes outside business hours.">
        <div className="space-y-4">
          <Toggle
            checked={away.enabled}
            onChange={(enabled) => setAway({ ...away, enabled })}
            disabled={!hours.enabled}
            label="Send an away message"
            hint={hours.enabled ? "At most once every 12 hours per conversation." : "Turn on business hours first."}
          />
          <textarea className={textareaClass} rows={3} maxLength={1000} disabled={!away.enabled || !hours.enabled} value={away.text} onChange={(event) => setAway({ ...away, text: event.target.value })} />
        </div>
      </SettingsCard>

      <SettingsCard title="Greeting" description="An automatic first reply to new conversations while you're open.">
        <div className="space-y-4">
          <Toggle checked={greeting.enabled} onChange={(enabled) => setGreeting({ ...greeting, enabled })} label="Greet new conversations" hint="Sent once, right after the customer's first message." />
          <textarea className={textareaClass} rows={3} maxLength={1000} disabled={!greeting.enabled} value={greeting.text} onChange={(event) => setGreeting({ ...greeting, text: event.target.value })} />
        </div>
      </SettingsCard>

      <SaveButton pending={pending} />
    </form>
  )
}
