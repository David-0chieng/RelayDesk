import "server-only"

/**
 * The public demo: a sample workspace ("Mlima Coffee") that anyone can sign in to from the
 * sign-in page. It's rebuilt from scratch once it's a day old, and it never sends email or
 * channel messages. Turn it off with DEMO_ACCOUNTS=off.
 */

export const DEMO_PASSWORD = "relaydesk-demo"
/** `.example` is reserved (RFC 2606), so nothing can ever be delivered to these addresses. */
export const DEMO_EMAIL_DOMAIN = "mlimacoffee.example"
/** How long a demo workspace lives before the next demo sign-in rebuilds it. */
export const DEMO_RESET_HOURS = 24

export type DemoRole = "admin" | "agent"

export interface DemoAccount {
  role: DemoRole
  name: string
  email: string
  jobTitle: string
}

export const DEMO_ACCOUNTS: Record<DemoRole, DemoAccount> = {
  admin: {
    role: "admin",
    name: "Wanjiru Kamau",
    email: `wanjiru@${DEMO_EMAIL_DOMAIN}`,
    jobTitle: "Customer experience lead",
  },
  agent: {
    role: "agent",
    name: "Baraka Otieno",
    email: `baraka@${DEMO_EMAIL_DOMAIN}`,
    jobTitle: "Support specialist",
  },
}

/** On unless DEMO_ACCOUNTS is "off" (or "false", "0", "no"). */
export function demoEnabled() {
  const value = (process.env.DEMO_ACCOUNTS ?? "").trim().toLowerCase()
  return !["off", "false", "0", "no"].includes(value)
}

/** Every demo teammate's address, including the ones that can't sign in. */
export const isDemoEmail = (email: string) => email.trim().toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`)
