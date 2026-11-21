export const TEAM_SIZES = ["Just me", "2–5", "6–20", "21–50", "51+"] as const
export type TeamSize = (typeof TEAM_SIZES)[number]

export const CONTACT_TOPICS = ["sales", "question"] as const
export type ContactTopic = (typeof CONTACT_TOPICS)[number]

export type ContactField = "name" | "email" | "company" | "teamSize" | "message"

export const CONTACT_LIMITS = {
  name: 80,
  email: 120,
  company: 120,
  message: 2000,
} as const

export interface ContactState {
  status: "idle" | "error" | "sent"
  errors?: Partial<Record<ContactField, string>>
  /** Problem that isn't tied to one field, e.g. the message couldn't be forwarded. */
  formError?: string
  sentTo?: { firstName: string; email: string }
}
