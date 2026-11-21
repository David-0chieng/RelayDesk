import "server-only"

import { redirect } from "next/navigation"

import { getSession, type SessionContext } from "./session"

/** For pages: the signed-in agent, or a redirect to the sign-in page. */
export async function requireAgent(): Promise<SessionContext> {
  const session = await getSession()
  if (!session) redirect("/login")
  return session
}

/** For admin-only pages. Agents are sent back to the inbox. */
export async function requireAdmin(): Promise<SessionContext> {
  const session = await requireAgent()
  if (session.role !== "admin") redirect("/inbox")
  return session
}
