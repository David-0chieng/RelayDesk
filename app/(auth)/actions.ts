"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"

import {
  checkCredentials,
  completePasswordReset,
  findUserByEmail,
  findValidInvite,
  joinWorkspace,
  normalizeEmail,
  registerFromInvite,
  registerWithWorkspace,
  requestPasswordReset,
} from "@/lib/server/auth/accounts"
import { createSession, destroySession, getSession, switchWorkspace } from "@/lib/server/auth/session"
import { fieldErrors } from "@/lib/server/api"
import { verifyPassword } from "@/lib/server/crypto"
import { demoEnabled, isDemoEmail, type DemoRole } from "@/lib/server/demo/accounts"
import { ensureDemoWorkspace } from "@/lib/server/demo/seed"
import { clientIp, rateLimit } from "@/lib/server/rate-limit"

export interface AuthFormState {
  error?: string
  fields?: Record<string, string>
  notice?: string
}

const email = z.email("Enter a valid email address.").max(200)
const password = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(256, "That password is too long.")
const name = z.string().trim().min(1, "Tell us your name.").max(80, "Keep it under 80 characters.")

const read = (formData: FormData) => Object.fromEntries(formData) as Record<string, unknown>

/** Only allow redirects within this site, e.g. "/inbox?c=12". */
function safeNext(value: unknown) {
  const next = typeof value === "string" ? value : ""
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/inbox"
}

async function limitByIp(action: string, limit: number, windowSeconds: number) {
  const ip = clientIp(await headers())
  return (await rateLimit(`${action}:${ip}`, limit, windowSeconds)).allowed
}

const TOO_MANY = { error: "Too many attempts. Wait a few minutes and try again." }
const DEMO_UNAVAILABLE = "The demo couldn't be opened just now. Try again in a moment."

export async function signUp(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({
      name,
      email,
      password,
      workspaceName: z.string().trim().min(2, "Give your workspace a name.").max(60, "Keep it under 60 characters."),
    })
    .safeParse(read(formData))
  if (!parsed.success) return { fields: fieldErrors(parsed.error) }
  if (isDemoEmail(parsed.data.email)) return { fields: { email: "That address belongs to the demo. Use your own email to create a workspace." } }
  if (!(await limitByIp("signup", 10, 3600))) return TOO_MANY

  const result = await registerWithWorkspace(parsed.data)
  if ("error" in result) {
    return { fields: { email: "There's already an account with this email. Sign in instead." } }
  }
  await createSession(result.userId, result.workspaceId)
  redirect("/inbox")
}

export async function signIn(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = read(formData)
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password.").max(256) }).safeParse(values)
  if (!parsed.success) return { fields: fieldErrors(parsed.error) }
  if (!(await limitByIp("signin", 30, 900))) return TOO_MANY

  const demo = isDemoEmail(parsed.data.email)
  if (demo && !demoEnabled()) return { error: "That email and password don't match. Check them and try again." }
  // Typing the demo details works too; the workspace may need building (or rebuilding) first.
  if (demo) {
    try {
      await ensureDemoWorkspace()
    } catch (error) {
      console.error("[demo] couldn't prepare the demo workspace:", error)
      return { error: DEMO_UNAVAILABLE }
    }
  }
  const result = await checkCredentials(parsed.data.email, parsed.data.password)
  if (!result.ok) {
    if (result.reason === "locked") {
      return { error: "Too many wrong passwords. This account is locked for 15 minutes; you can also reset your password." }
    }
    return { error: "That email and password don't match. Check them and try again." }
  }
  if (!result.workspaceId) {
    return { error: "This account isn't part of any workspace anymore. Ask an admin to invite you again." }
  }
  await createSession(result.userId, result.workspaceId)
  redirect(safeNext(values.next))
}

/** One-click sign-in to the shared demo workspace, as its admin or as an agent. */
export async function signInAsDemo(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!demoEnabled()) return { error: "The demo isn't available on this server." }
  if (!(await limitByIp("demo", 30, 900))) return TOO_MANY
  const role: DemoRole = formData.get("role") === "agent" ? "agent" : "admin"
  try {
    // Switching between the demo accounts shouldn't leave the old session behind.
    if (await getSession()) await destroySession()
    await startDemoSession(role)
  } catch (error) {
    console.error("[demo] sign-in failed:", error)
    return { error: DEMO_UNAVAILABLE }
  }
  redirect("/inbox")
}

async function startDemoSession(role: DemoRole) {
  for (let attempt = 0; ; attempt++) {
    const demo = await ensureDemoWorkspace()
    try {
      await createSession(demo.userIds[role], demo.workspaceId)
      return
    } catch (error) {
      // Another visitor's sign-in rebuilt the demo in between; go again with the new one.
      if (attempt > 0) throw error
    }
  }
}

/** From the demo banner: leave the demo and start a workspace of your own. */
export async function leaveDemo() {
  await destroySession()
  redirect("/signup")
}

export async function signOut() {
  await destroySession()
  redirect("/login")
}

export async function requestReset(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z.object({ email }).safeParse(read(formData))
  if (!parsed.success) return { fields: fieldErrors(parsed.error) }
  if (!(await limitByIp("reset", 5, 900))) return TOO_MANY
  const result = await requestPasswordReset(parsed.data.email)
  if (!result.mailConfigured) {
    return {
      error: "Email isn't set up on this server yet, so we can't send a link. Ask a workspace admin for a reset link from Settings → Team.",
    }
  }
  return { notice: "If there's an account for that address, a reset link is on its way. It expires in an hour." }
}

export async function resetPassword(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = z
    .object({ token: z.string().min(10), password, confirm: z.string() })
    .refine((data) => data.password === data.confirm, { message: "The passwords don't match.", path: ["confirm"] })
    .safeParse(read(formData))
  if (!parsed.success) return { fields: fieldErrors(parsed.error) }
  if (!(await limitByIp("reset-complete", 10, 900))) return TOO_MANY
  const userId = await completePasswordReset(parsed.data.token, parsed.data.password)
  if (!userId) return { error: "This reset link has expired or was already used. Ask for a new one." }
  redirect("/login?reset=1")
}

export async function acceptInvite(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = read(formData)
  const token = typeof values.token === "string" ? values.token : ""
  if (!(await limitByIp("invite", 20, 900))) return TOO_MANY
  const invite = await findValidInvite(token)
  if (!invite) return { error: "This invite has expired or was already used. Ask your admin for a new one." }

  const session = await getSession()
  if (session && normalizeEmail(session.user.email) === normalizeEmail(invite.email)) {
    await joinWorkspace({ inviteId: invite.id, workspaceId: invite.workspaceId, userId: session.user.id, role: invite.role })
    await switchWorkspace(session, invite.workspaceId)
    redirect("/inbox")
  }

  const existing = await findUserByEmail(invite.email)
  if (existing) {
    const parsed = z.object({ password: z.string().min(1, "Enter your password.") }).safeParse(values)
    if (!parsed.success) return { fields: fieldErrors(parsed.error) }
    if (!(await verifyPassword(parsed.data.password, existing.passwordHash))) {
      return { fields: { password: "That password isn't right." } }
    }
    await joinWorkspace({ inviteId: invite.id, workspaceId: invite.workspaceId, userId: existing.id, role: invite.role })
    await createSession(existing.id, invite.workspaceId)
    redirect("/inbox")
  }

  const parsed = z.object({ name, password }).safeParse(values)
  if (!parsed.success) return { fields: fieldErrors(parsed.error) }
  const userId = await registerFromInvite({ name: parsed.data.name, email: invite.email, password: parsed.data.password })
  await joinWorkspace({ inviteId: invite.id, workspaceId: invite.workspaceId, userId, role: invite.role })
  await createSession(userId, invite.workspaceId)
  redirect("/inbox")
}
