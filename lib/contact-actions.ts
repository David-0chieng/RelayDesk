"use server"

import {
  CONTACT_LIMITS,
  CONTACT_TOPICS,
  TEAM_SIZES,
  type ContactField,
  type ContactState,
  type ContactTopic,
  type TeamSize,
} from "@/lib/contact"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export async function sendContactRequest(_previous: ContactState, formData: FormData): Promise<ContactState> {
  const read = (key: string) => {
    const value = formData.get(key)
    return typeof value === "string" ? value.trim() : ""
  }

  const values: Record<ContactField, string> = {
    name: read("name").replace(/\s+/g, " "),
    email: read("email").toLowerCase(),
    company: read("company").replace(/\s+/g, " "),
    teamSize: read("teamSize"),
    message: read("message"),
  }
  const topicValue = read("topic")
  const topic: ContactTopic = CONTACT_TOPICS.includes(topicValue as ContactTopic) ? (topicValue as ContactTopic) : "sales"
  const sentTo = { firstName: values.name.split(" ")[0] ?? "", email: values.email }

  // People never see the "website" field; bots fill in everything. Pretend it worked.
  if (read("website")) return { status: "sent", sentTo }

  const errors: Partial<Record<ContactField, string>> = {}
  if (!values.name) errors.name = "Please tell us your name."
  else if (values.name.length > CONTACT_LIMITS.name) errors.name = `Keep it under ${CONTACT_LIMITS.name} characters.`

  if (!values.email) errors.email = "We need an email address to reply to."
  else if (values.email.length > CONTACT_LIMITS.email || !EMAIL_PATTERN.test(values.email)) {
    errors.email = "That email address doesn't look right."
  }

  // Sales needs to know who they're talking to; a quick question only needs the question.
  if (topic === "sales") {
    if (!values.company) errors.company = "Add your company or shop name."
    if (!TEAM_SIZES.includes(values.teamSize as TeamSize)) errors.teamSize = "Pick the size closest to your team."
  } else if (!values.message) {
    errors.message = "What would you like to ask?"
  }
  if (values.company.length > CONTACT_LIMITS.company) errors.company = `Keep it under ${CONTACT_LIMITS.company} characters.`
  if (values.teamSize && !TEAM_SIZES.includes(values.teamSize as TeamSize)) errors.teamSize = "Pick one of the team sizes."

  if (values.message.length > CONTACT_LIMITS.message) {
    errors.message = `Keep it under ${CONTACT_LIMITS.message} characters.`
  }

  if (Object.keys(errors).length > 0) return { status: "error", errors }

  const request = { topic, ...values, receivedAt: new Date().toISOString() }
  const webhook = process.env.CONTACT_WEBHOOK_URL

  if (!webhook) {
    console.info("[contact] New request (set CONTACT_WEBHOOK_URL to forward these):", request)
    return { status: "sent", sentTo }
  }

  try {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error(`Webhook answered ${response.status}`)
  } catch (error) {
    console.error("[contact] Could not forward request:", error)
    return {
      status: "error",
      formError: "We couldn't send your message just now. Please try again in a minute.",
    }
  }

  return { status: "sent", sentTo }
}
