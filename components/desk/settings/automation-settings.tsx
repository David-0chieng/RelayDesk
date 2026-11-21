"use client"

import { useState } from "react"
import { IconLoader2, IconPencil, IconPlus, IconTrash, IconX } from "@tabler/icons-react"

import { ACTIONS, AUTOMATION_EVENTS, CONDITION_ATTRIBUTES, OPERATOR_LABELS, type Action, type AutomationEvent, type Condition, type ValueInput } from "@/lib/shared/automation"
import { CHANNELS } from "@/lib/shared/types"
import { describeActions, MACRO_ME, type Lookups } from "@/lib/client/actions-text"
import { api } from "@/lib/client/api"
import { CHANNEL_NAMES, formatRelative, PRIORITY_NAMES, STATUS_NAMES } from "@/lib/client/format"
import { useNow } from "@/components/desk/parts"
import { ConfirmButton, EmptyState, Field, inputClass, primaryButton, SettingsCard, textareaClass, Toggle, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export interface RuleRow {
  id: string
  name: string
  description: string
  event: AutomationEvent
  conditions: Condition[]
  actions: Action[]
  enabled: boolean
  runCount: number
  lastRunAt: string | null
}

export type { Lookups }

function optionsFor(input: ValueInput, lookups: Lookups): { value: string; label: string }[] | null {
  switch (input) {
    case "agent":
      return lookups.agents.map((agent) => ({ value: agent.id, label: agent.name }))
    case "team":
      return lookups.teams.map((team) => ({ value: team.id, label: team.name }))
    case "label":
      return lookups.labels.map((label) => ({ value: label.id, label: label.name }))
    case "inbox":
      return lookups.inboxes.map((inbox) => ({ value: inbox.id, label: inbox.name }))
    case "sla":
      return lookups.slaPolicies.map((policy) => ({ value: policy.id, label: policy.name }))
    case "channel":
      return CHANNELS.map((channel) => ({ value: channel, label: CHANNEL_NAMES[channel] }))
    case "status":
      return (["open", "pending", "snoozed", "resolved"] as const).map((status) => ({ value: status, label: STATUS_NAMES[status] }))
    case "priority":
      return (["none", "low", "medium", "high", "urgent"] as const).map((priority) => ({ value: priority, label: PRIORITY_NAMES[priority] }))
    case "message_type":
      return [
        { value: "incoming", label: "From the customer" },
        { value: "outgoing", label: "From the team" },
        { value: "note", label: "Private note" },
      ]
    case "business_hours":
      return [
        { value: "open", label: "Open (within hours)" },
        { value: "closed", label: "Closed (outside hours)" },
      ]
    default:
      return null
  }
}

/** One sentence that says what a rule does, for the list. */
function describe(rule: RuleRow, lookups: Lookups) {
  const names = new Map<string, string>([...lookups.agents, ...lookups.teams, ...lookups.labels, ...lookups.inboxes, ...lookups.slaPolicies].map((item) => [item.id, item.name]))
  const value = (raw: string) => names.get(raw) ?? raw
  const when = AUTOMATION_EVENTS.find((event) => event.value === rule.event)?.label.replace(/^A /, "a ") ?? rule.event
  const conditions = rule.conditions
    .map((condition, index) => {
      const attribute = CONDITION_ATTRIBUTES.find((item) => item.key === condition.attribute)?.label.toLowerCase() ?? condition.attribute
      const values = condition.values.map(value).join(" or ")
      const text = `${attribute} ${OPERATOR_LABELS[condition.operator]}${values ? ` “${values}”` : ""}`
      return index ? `${condition.join === "or" ? "or" : "and"} ${text}` : text
    })
    .join(" ")
  return `When ${when}${conditions ? ` and ${conditions}` : ""}: ${describeActions(rule.actions, lookups)}.`
}


export function AutomationSettings({ rules, lookups }: { rules: RuleRow[]; lookups: Lookups }) {
  const action = useAction()
  const now = useNow()
  const [editing, setEditing] = useState<RuleRow | null>(null)
  const blank: RuleRow = {
    id: "",
    name: "",
    description: "",
    event: "conversation_created",
    conditions: [],
    actions: [{ type: "add_label", params: [] }],
    enabled: true,
    runCount: 0,
    lastRunAt: null,
  }

  return (
    <>
      <SettingsCard
        title="Automation rules"
        description="Do routine work automatically: route by keyword, tag by channel, set priorities, reply out of hours. Rules run in order, top to bottom."
        actions={
          <Button type="button" onClick={() => setEditing(blank)} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
            <IconPlus className="size-4" />
            New rule
          </Button>
        }
        bodyClassName={rules.length ? "p-0" : undefined}
      >
        {rules.length === 0 ? (
          <EmptyState
            title="No rules yet"
            body="For example: when a conversation is created and the message contains “refund”, add the Billing label and move it to the Billing team."
          />
        ) : (
          <ul className="divide-y divide-desk-line">
            {rules.map((rule) => (
              <li key={rule.id} className="flex items-start gap-4 px-5 py-4">
                <Switch
                  checked={rule.enabled}
                  aria-label={rule.enabled ? `Turn off ${rule.name}` : `Turn on ${rule.name}`}
                  onCheckedChange={(enabled) => void action.run(() => api.patch(`/api/app/automations/${rule.id}`, { enabled }), { success: enabled ? "Rule on" : "Rule off" })}
                  className="mt-0.5 shrink-0 data-checked:bg-brand-500 data-unchecked:bg-[#dfe2ec] dark:data-unchecked:bg-desk-line"
                />
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-[14px] font-semibold", rule.enabled ? "text-desk-ink" : "text-desk-ink-3")}>{rule.name}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-desk-ink-2">{describe(rule, lookups)}</span>
                  <span className="mt-1 block text-[11.5px] text-desk-ink-3">
                    {rule.runCount ? `Ran ${rule.runCount} ${rule.runCount === 1 ? "time" : "times"}${rule.lastRunAt && now ? `, last ${formatRelative(rule.lastRunAt, now)}` : ""}` : "Hasn't run yet"}
                  </span>
                </span>
                <button type="button" aria-label={`Edit ${rule.name}`} onClick={() => setEditing(rule)} className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink">
                  <IconPencil className="size-4" />
                </button>
                <ConfirmButton
                  variant="icon"
                  label={<IconTrash className="size-4" />}
                  title={`Delete “${rule.name}”?`}
                  description="Conversations it already changed stay as they are."
                  onConfirm={() => action.run(() => api.delete(`/api/app/automations/${rule.id}`), { success: "Rule deleted" })}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
      {editing ? <RuleBuilder key={editing.id || "new"} rule={editing} lookups={lookups} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

function ValuePicker({
  input,
  values,
  onChange,
  lookups,
  multiple,
  extraOptions = [],
  label = "Value",
}: {
  input: ValueInput
  values: string[]
  onChange: (values: string[]) => void
  lookups: Lookups
  multiple?: boolean
  extraOptions?: { value: string; label: string }[]
  /** Accessible name for the field, e.g. the action it belongs to. */
  label?: string
}) {
  const base = optionsFor(input, lookups)
  const options = base ? [...extraOptions, ...base] : null
  if (input === "none") return null
  if (input === "hours") {
    return <input type="number" aria-label={label} min={1} max={720} className={cn(inputClass, "w-28")} value={values[0] ?? "24"} onChange={(event) => onChange([event.target.value])} />
  }
  if (!options) {
    return input === "text" ? (
      <input aria-label={label} className={inputClass} value={values.join(", ")} onChange={(event) => onChange(event.target.value.split(",").map((part) => part.trimStart()))} placeholder="refund, money back" />
    ) : null
  }
  if (!options.length) return <span className="text-[12.5px] text-desk-ink-3">Nothing to pick yet.</span>
  if (multiple) {
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const on = values.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? values.filter((value) => value !== option.value) : [...values, option.value])}
              className={cn("rounded-full border px-2.5 py-1 text-[12px]", on ? "border-brand-400 bg-brand-100 font-medium text-brand-900 dark:bg-brand-400/15 dark:text-brand-200" : "border-desk-line text-desk-ink-2 hover:bg-desk-subtle")}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <select aria-label={label} className={inputClass} value={values[0] ?? ""} onChange={(event) => onChange(event.target.value ? [event.target.value] : [])}>
      <option value="">Choose…</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

function RuleBuilder({ rule, lookups, onClose }: { rule: RuleRow; lookups: Lookups; onClose: () => void }) {
  const [draft, setDraft] = useState(rule)
  const { run, pending, fields } = useAction()
  const setCondition = (index: number, patch: Partial<Condition>) =>
    setDraft({ ...draft, conditions: draft.conditions.map((condition, position) => (position === index ? { ...condition, ...patch } : condition)) })

  async function save() {
    const body = {
      name: draft.name,
      description: draft.description,
      event: draft.event,
      enabled: draft.enabled,
      conditions: draft.conditions.map((condition) => ({ ...condition, values: condition.values.map((value) => value.trim()).filter(Boolean) })),
      actions: draft.actions,
    }
    const done = await run(() => (draft.id ? api.patch(`/api/app/automations/${draft.id}`, body) : api.post("/api/app/automations", body)), { success: "Rule saved" })
    if (done) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b border-desk-line px-5 pt-4 pb-3">
          <DialogTitle className="text-base">{draft.id ? "Edit rule" : "New automation rule"}</DialogTitle>
        </DialogHeader>
        <form
          id="rule-form"
          className="max-h-[calc(92dvh-130px)] space-y-6 overflow-y-auto px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={fields.name}>
              <input className={inputClass} required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Refunds go to Billing" autoFocus />
            </Field>
            <Field label="Description" optional>
              <input className={inputClass} maxLength={300} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            </Field>
          </div>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-desk-ink-3 uppercase">When</h3>
            <select className={cn(inputClass, "max-w-md")} value={draft.event} onChange={(event) => setDraft({ ...draft, event: event.target.value as AutomationEvent })}>
              {AUTOMATION_EVENTS.map((event) => (
                <option key={event.value} value={event.value}>
                  {event.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[12px] text-desk-ink-3">{AUTOMATION_EVENTS.find((event) => event.value === draft.event)?.hint}</p>
          </section>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-desk-ink-3 uppercase">If (optional)</h3>
            <div className="space-y-2.5">
              {draft.conditions.map((condition, index) => {
                const attribute = CONDITION_ATTRIBUTES.find((item) => item.key === condition.attribute) ?? CONDITION_ATTRIBUTES[0]
                const needsValue = condition.operator !== "is_present" && condition.operator !== "is_not_present"
                return (
                  <div key={index} className="space-y-2">
                    {index > 0 ? (
                      <select
                        aria-label="Join"
                        className={cn(inputClass, "h-8 w-20 text-[12.5px]")}
                        value={condition.join ?? "and"}
                        onChange={(event) => setCondition(index, { join: event.target.value as "and" | "or" })}
                      >
                        <option value="and">and</option>
                        <option value="or">or</option>
                      </select>
                    ) : null}
                    <div className="flex flex-wrap items-start gap-2 rounded-lg border border-desk-line p-2.5">
                      <select
                        aria-label="Attribute"
                        className={cn(inputClass, "w-44")}
                        value={condition.attribute}
                        onChange={(event) => {
                          const next = CONDITION_ATTRIBUTES.find((item) => item.key === event.target.value)!
                          setCondition(index, { attribute: next.key, operator: next.operators[0], values: [] })
                        }}
                      >
                        {CONDITION_ATTRIBUTES.map((item) => (
                          <option key={item.key} value={item.key}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Comparison"
                        className={cn(inputClass, "w-36")}
                        value={condition.operator}
                        onChange={(event) => setCondition(index, { operator: event.target.value as Condition["operator"] })}
                      >
                        {attribute.operators.map((operator) => (
                          <option key={operator} value={operator}>
                            {OPERATOR_LABELS[operator]}
                          </option>
                        ))}
                      </select>
                      <div className="min-w-[180px] flex-1">
                        {needsValue ? <ValuePicker input={attribute.input} values={condition.values} onChange={(values) => setCondition(index, { values })} lookups={lookups} /> : null}
                      </div>
                      <button
                        type="button"
                        aria-label="Remove condition"
                        onClick={() => setDraft({ ...draft, conditions: draft.conditions.filter((_, position) => position !== index) })}
                        className="inline-flex size-10 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle"
                      >
                        <IconX className="size-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    conditions: [...draft.conditions, { attribute: "message_content", operator: "contains", values: [], ...(draft.conditions.length ? { join: "and" as const } : {}) }],
                  })
                }
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1264d6] hover:underline dark:text-blue-400"
              >
                <IconPlus className="size-4" /> Add a condition
              </button>
              {draft.conditions.length === 0 ? <p className="text-[12px] text-desk-ink-3">No conditions: the rule runs every time.</p> : null}
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-desk-ink-3 uppercase">Then</h3>
            <ActionsEditor actions={draft.actions} onChange={(actions) => setDraft({ ...draft, actions })} lookups={lookups} />
          </section>

          <Toggle checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} label="Rule is on" hint="Rules never trigger other rules, so they can't loop." />
        </form>
        <DialogFooter className="m-0 border-t border-desk-line p-4">
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rule-form" disabled={pending} className={primaryButton}>
            {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
            Save rule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The "then do this" list, shared by automation rules and macros. */
export function ActionsEditor({ actions, onChange, lookups, forMacro = false }: { actions: Action[]; onChange: (actions: Action[]) => void; lookups: Lookups; forMacro?: boolean }) {
  const setActionAt = (index: number, patch: Partial<Action>) => onChange(actions.map((item, position) => (position === index ? { ...item, ...patch } : item)))
  return (
    <div className="space-y-2.5">
      {actions.map((item, index) => {
        const definition = ACTIONS.find((entry) => entry.type === item.type) ?? ACTIONS[0]
        return (
          <div key={index} className="flex flex-wrap items-start gap-2 rounded-lg border border-desk-line p-2.5">
            <select
              aria-label="Action"
              className={cn(inputClass, "w-52")}
              value={item.type}
              onChange={(event) => setActionAt(index, { type: event.target.value as Action["type"], params: [] })}
            >
              {ACTIONS.map((entry) => (
                <option key={entry.type} value={entry.type}>
                  {entry.label}
                </option>
              ))}
            </select>
            <div className="min-w-[200px] flex-1">
              {definition.input === "text" ? (
                <>
                  <textarea
                    className={textareaClass}
                    rows={2}
                    maxLength={5000}
                    aria-label={definition.label}
                    value={item.params[0] ?? ""}
                    onChange={(event) => setActionAt(index, { params: [event.target.value] })}
                    placeholder={
                      item.type === "send_message"
                        ? forMacro
                          ? "Hi {{contact.first_name | there}}, your refund is on its way. It usually shows on your statement within 5 working days."
                          : "Thanks for your message! Our billing team will reply shortly."
                        : "Check the order in the shop admin first."
                    }
                  />
                  {forMacro ? (
                    <p className="mt-1 text-[11.5px] text-desk-ink-3">
                      Use {"{{contact.first_name}}"}, {"{{contact.name}}"}, {"{{agent.first_name}}"} or {"{{conversation.id}}"}. Add a fallback like {"{{contact.first_name | there}}"}.
                    </p>
                  ) : null}
                </>
              ) : (
                <ValuePicker
                  input={definition.input}
                  values={item.params}
                  onChange={(params) => setActionAt(index, { params })}
                  lookups={lookups}
                  multiple={definition.multiple}
                  extraOptions={forMacro && item.type === "assign_agent" ? [{ value: MACRO_ME, label: "Whoever runs the macro" }] : []}
                  label={definition.label}
                />
              )}
            </div>
            <button
              type="button"
              aria-label="Remove action"
              disabled={actions.length === 1}
              onClick={() => onChange(actions.filter((_, position) => position !== index))}
              className="inline-flex size-10 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle disabled:opacity-30"
            >
              <IconX className="size-4" />
            </button>
          </div>
        )
      })}
      <button
        type="button"
        onClick={() => onChange([...actions, { type: forMacro ? "send_message" : "add_label", params: [] }])}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1264d6] hover:underline dark:text-blue-400"
      >
        <IconPlus className="size-4" /> Add an action
      </button>
    </div>
  )
}
