import { ACTIONS, type Action } from "@/lib/shared/automation"
import { PRIORITY_NAMES, STATUS_NAMES } from "@/lib/client/format"

/** In a macro, "Assign to" can mean whoever runs it. */
export const MACRO_ME = "me"

export interface Lookups {
  agents: { id: string; name: string }[]
  teams: { id: string; name: string }[]
  labels: { id: string; name: string }[]
  inboxes: { id: string; name: string }[]
  slaPolicies: { id: string; name: string }[]
}

const VALUE_NAMES: Record<string, string> = { ...STATUS_NAMES, ...PRIORITY_NAMES, [MACRO_ME]: "whoever runs it", none: "nobody" }

/** "Add labels Refund, then send a message", for rule and macro lists. */
export function describeActions(actions: Action[], lookups: Lookups) {
  const names = new Map<string, string>([...lookups.agents, ...lookups.teams, ...lookups.labels, ...lookups.inboxes, ...lookups.slaPolicies].map((item) => [item.id, item.name]))
  const value = (raw: string) => names.get(raw) ?? VALUE_NAMES[raw] ?? raw
  return actions
    .map((action) => {
      const definition = ACTIONS.find((item) => item.type === action.type)
      const label = definition?.label.toLowerCase() ?? action.type
      if (definition?.input === "text" || definition?.input === "none") return label
      if (definition?.input === "hours") return `snooze for ${action.params[0] ?? 24} hours`
      return action.params.length ? `${label} ${action.params.map(value).join(", ")}` : label
    })
    .join(", then ")
}

/** The same summary as a sentence of its own: "Add labels Refund, then send a message". */
export const describeActionsSentence = (actions: Action[], lookups: Lookups) => {
  const text = describeActions(actions, lookups)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
