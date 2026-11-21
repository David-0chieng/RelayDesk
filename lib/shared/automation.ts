/**
 * Automation rules: when <event> happens and <conditions> match, do <actions>.
 * Shared by the rule engine (server) and the rule builder (settings).
 */

export const AUTOMATION_EVENTS = [
  { value: "conversation_created", label: "A conversation is created", hint: "The first message from a new conversation" },
  { value: "message_created", label: "A message is received or sent", hint: "Every new message, from the customer or the team" },
  { value: "conversation_updated", label: "A conversation changes", hint: "Status, assignee, team, labels or priority change" },
  { value: "conversation_resolved", label: "A conversation is resolved", hint: "Someone (or something) marks it resolved" },
] as const

export type AutomationEvent = (typeof AUTOMATION_EVENTS)[number]["value"]

export type ConditionOperator = "equal_to" | "not_equal_to" | "contains" | "does_not_contain" | "is_present" | "is_not_present" | "starts_with"

export interface Condition {
  attribute: string
  operator: ConditionOperator
  values: string[]
  /** How this condition joins the previous one. */
  join?: "and" | "or"
}

export type ActionType =
  | "assign_agent"
  | "assign_team"
  | "add_label"
  | "remove_label"
  | "change_status"
  | "change_priority"
  | "snooze"
  | "send_message"
  | "add_note"
  | "mute"
  | "apply_sla"

export interface Action {
  type: ActionType
  params: string[]
}

/** What the value of a condition or action is picked from. */
export type ValueInput =
  | "text"
  | "agent"
  | "team"
  | "label"
  | "inbox"
  | "channel"
  | "status"
  | "priority"
  | "message_type"
  | "business_hours"
  | "hours"
  | "sla"
  | "none"

const TEXT_OPERATORS: ConditionOperator[] = ["contains", "does_not_contain", "equal_to", "not_equal_to", "starts_with", "is_present", "is_not_present"]
const CHOICE_OPERATORS: ConditionOperator[] = ["equal_to", "not_equal_to"]
const PRESENCE_OPERATORS: ConditionOperator[] = ["equal_to", "not_equal_to", "is_present", "is_not_present"]

export const CONDITION_ATTRIBUTES: { key: string; label: string; input: ValueInput; operators: ConditionOperator[] }[] = [
  { key: "message_content", label: "Message text", input: "text", operators: TEXT_OPERATORS },
  { key: "message_type", label: "Message direction", input: "message_type", operators: CHOICE_OPERATORS },
  { key: "subject", label: "Email subject", input: "text", operators: TEXT_OPERATORS },
  { key: "status", label: "Status", input: "status", operators: CHOICE_OPERATORS },
  { key: "priority", label: "Priority", input: "priority", operators: CHOICE_OPERATORS },
  { key: "inbox_id", label: "Inbox", input: "inbox", operators: CHOICE_OPERATORS },
  { key: "channel", label: "Channel", input: "channel", operators: CHOICE_OPERATORS },
  { key: "team_id", label: "Team", input: "team", operators: PRESENCE_OPERATORS },
  { key: "assignee_id", label: "Assignee", input: "agent", operators: PRESENCE_OPERATORS },
  { key: "labels", label: "Labels", input: "label", operators: PRESENCE_OPERATORS },
  { key: "contact_email", label: "Customer email", input: "text", operators: TEXT_OPERATORS },
  { key: "contact_phone", label: "Customer phone", input: "text", operators: TEXT_OPERATORS },
  { key: "contact_name", label: "Customer name", input: "text", operators: TEXT_OPERATORS },
  { key: "business_hours", label: "Business hours", input: "business_hours", operators: ["equal_to"] },
]

export const OPERATOR_LABELS: Record<ConditionOperator, string> = {
  equal_to: "is",
  not_equal_to: "is not",
  contains: "contains",
  does_not_contain: "doesn't contain",
  starts_with: "starts with",
  is_present: "is set",
  is_not_present: "is not set",
}

export const ACTIONS: { type: ActionType; label: string; input: ValueInput; multiple?: boolean }[] = [
  { type: "assign_agent", label: "Assign to", input: "agent" },
  { type: "assign_team", label: "Move to team", input: "team" },
  { type: "add_label", label: "Add labels", input: "label", multiple: true },
  { type: "remove_label", label: "Remove labels", input: "label", multiple: true },
  { type: "change_status", label: "Change status to", input: "status" },
  { type: "change_priority", label: "Set priority to", input: "priority" },
  { type: "snooze", label: "Snooze for (hours)", input: "hours" },
  { type: "send_message", label: "Send a message", input: "text" },
  { type: "add_note", label: "Add a private note", input: "text" },
  { type: "mute", label: "Mute the conversation", input: "none" },
  { type: "apply_sla", label: "Apply SLA policy", input: "sla" },
]
