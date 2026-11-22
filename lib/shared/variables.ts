/** Fills variables like {{contact.first_name}} or {{contact.first_name | there}} (used by saved replies and macros). */
export function fillVariables(text: string, values: Record<string, string | null | undefined>) {
  return text.replace(/\{\{\s*([a-z_.]+)\s*(?:\|\s*([^}]*?)\s*)?\}\}/gi, (match, key: string, fallback?: string) => {
    const value = values[key.toLowerCase()]
    if (value) return value
    if (fallback !== undefined) return fallback.replace(/^['"]|['"]$/g, "")
    return match
  })
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/** Customers without a name are shown by their email or phone, or as "Visitor"; none of those is a name to greet them by. */
const knownName = ({ name, email, phone }: { name: string; email: string | null; phone: string | null }) => (name === (email || phone || "Visitor") ? "" : name.trim())

/** The values variables are filled with, for one conversation and the person replying. */
export function variablesFor(input: {
  contact: { name: string; email: string | null; phone: string | null }
  agent: { name: string; email: string }
  conversationNumber: number
  inboxName: string
}): Record<string, string | null> {
  const name = knownName(input.contact)
  return {
    "contact.name": name,
    "contact.first_name": firstName(name),
    "contact.last_name": name.split(/\s+/).slice(1).join(" "),
    "contact.email": input.contact.email,
    "contact.phone": input.contact.phone,
    "agent.name": input.agent.name,
    "agent.first_name": firstName(input.agent.name),
    "agent.email": input.agent.email,
    "conversation.id": String(input.conversationNumber),
    "inbox.name": input.inboxName,
  }
}
