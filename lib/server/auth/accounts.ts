import "server-only"

import { and, eq, gt, isNull, sql } from "drizzle-orm"

import { DUMMY_PASSWORD_HASH, hashPassword, randomToken, sha256, verifyPassword } from "../crypto"
import { db, schema } from "../db"
import { isDemoEmail } from "../demo/accounts"
import { appUrl } from "../env"
import { sendSystemEmail, simpleEmailHtml, systemMailConfigured } from "../mail"
import { createInbox } from "../services/inboxes"
import { destroyAllSessions } from "./session"

const MAX_FAILED_LOGINS = 10
const LOCK_MINUTES = 15
const RESET_TOKEN_MINUTES = 60

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export function slugify(value: string) {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "workspace"
  )
}

/** Slugs that mean something else, e.g. the demo's help center at /help/demo. */
const RESERVED_SLUGS = new Set(["demo"])

async function uniqueWorkspaceSlug(name: string) {
  const base = slugify(name)
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = attempt === 0 ? base : `${base}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4)}`
    if (RESERVED_SLUGS.has(candidate)) continue
    const [taken] = await db
      .select({ id: schema.workspaces.id })
      .from(schema.workspaces)
      .where(eq(schema.workspaces.slug, candidate))
      .limit(1)
    if (!taken) return candidate
  }
  return `${base}-${Date.now().toString(36)}`
}

export async function findUserByEmail(email: string) {
  const [user] = await db
    .select()
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${normalizeEmail(email)}`)
    .limit(1)
  return user ?? null
}

/** Sign-up: the person, their workspace and an admin membership, created together. */
export async function registerWithWorkspace(input: { name: string; email: string; password: string; workspaceName: string }) {
  const email = normalizeEmail(input.email)
  if (await findUserByEmail(email)) return { error: "emailTaken" as const }
  const passwordHash = await hashPassword(input.password)
  const slug = await uniqueWorkspaceSlug(input.workspaceName)

  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(schema.users)
      .values({ email, name: input.name.trim(), passwordHash, lastLoginAt: new Date() })
      .returning({ id: schema.users.id })
    const [workspace] = await tx
      .insert(schema.workspaces)
      .values({ name: input.workspaceName.trim(), slug })
      .returning({ id: schema.workspaces.id })
    await tx.insert(schema.memberships).values({ workspaceId: workspace.id, userId: user.id, role: "admin" })
    // Every workspace starts with website chat, so there's a snippet to paste right away.
    await createInbox(tx, { workspaceId: workspace.id, name: "Website chat", channel: "widget", memberIds: [user.id] })
    return { userId: user.id, workspaceId: workspace.id }
  })
}

export type SignInResult =
  | { ok: true; userId: string; workspaceId: string | null }
  | { ok: false; reason: "invalid" | "locked"; unlockAt?: Date }

export async function checkCredentials(emailInput: string, password: string): Promise<SignInResult> {
  const user = await findUserByEmail(emailInput)
  if (!user) {
    // Spend the same time as a real check so response times don't reveal which emails exist.
    await verifyPassword(password, DUMMY_PASSWORD_HASH)
    return { ok: false, reason: "invalid" }
  }
  // Wrong guesses never lock the shared demo accounts; anyone could lock everyone else out.
  const demo = isDemoEmail(user.email)
  if (!demo && user.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: "locked", unlockAt: user.lockedUntil }

  if (!(await verifyPassword(password, user.passwordHash))) {
    if (demo) return { ok: false, reason: "invalid" }
    const failed = user.failedLogins + 1
    await db
      .update(schema.users)
      .set({
        failedLogins: failed >= MAX_FAILED_LOGINS ? 0 : failed,
        lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : user.lockedUntil,
      })
      .where(eq(schema.users.id, user.id))
    return failed >= MAX_FAILED_LOGINS
      ? { ok: false, reason: "locked", unlockAt: new Date(Date.now() + LOCK_MINUTES * 60_000) }
      : { ok: false, reason: "invalid" }
  }

  await db
    .update(schema.users)
    .set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(schema.users.id, user.id))
  const [membership] = await db
    .select({ workspaceId: schema.memberships.workspaceId })
    .from(schema.memberships)
    .where(eq(schema.memberships.userId, user.id))
    .orderBy(schema.memberships.createdAt)
    .limit(1)
  return { ok: true, userId: user.id, workspaceId: membership?.workspaceId ?? null }
}

/* ─────────────────────────── Password reset ─────────────────────────── */

export async function issuePasswordReset(userId: string) {
  const token = randomToken(32)
  await db.insert(schema.passwordResets).values({
    tokenHash: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
  })
  return `${appUrl()}/reset-password?token=${token}`
}

/** Emails a reset link when system email is set up. Never reveals whether the address exists. */
export async function requestPasswordReset(email: string) {
  if (!systemMailConfigured()) return { emailed: false as const, mailConfigured: false }
  const user = await findUserByEmail(email)
  // Demo addresses can't receive mail, and the demo password isn't theirs to change.
  if (user && !isDemoEmail(user.email)) {
    const link = await issuePasswordReset(user.id)
    await sendSystemEmail({
      to: user.email,
      subject: "Reset your RelayDesk password",
      text: `Hi ${user.name},\n\nUse this link to choose a new password. It works once and expires in an hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
      html: simpleEmailHtml({
        heading: "Reset your password",
        paragraphs: [`Hi ${user.name},`, "Use the button below to choose a new password. The link works once and expires in an hour.", "If you didn't ask for this, you can ignore this email."],
        action: { label: "Choose a new password", url: link },
      }),
    })
  }
  return { emailed: true as const, mailConfigured: true }
}

export async function findValidReset(token: string) {
  const [reset] = await db
    .select({ userId: schema.passwordResets.userId, email: schema.users.email })
    .from(schema.passwordResets)
    .innerJoin(schema.users, eq(schema.users.id, schema.passwordResets.userId))
    .where(
      and(
        eq(schema.passwordResets.tokenHash, sha256(token)),
        isNull(schema.passwordResets.usedAt),
        gt(schema.passwordResets.expiresAt, new Date())
      )
    )
    .limit(1)
  return reset ?? null
}

export async function completePasswordReset(token: string, password: string) {
  const reset = await findValidReset(token)
  if (!reset) return null
  const passwordHash = await hashPassword(password)
  await db.transaction(async (tx) => {
    await tx
      .update(schema.passwordResets)
      .set({ usedAt: new Date() })
      .where(eq(schema.passwordResets.tokenHash, sha256(token)))
    await tx
      .update(schema.users)
      .set({ passwordHash, failedLogins: 0, lockedUntil: null })
      .where(eq(schema.users.id, reset.userId))
  })
  await destroyAllSessions(reset.userId)
  return reset.userId
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1)
  if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) return false
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(schema.users.id, userId))
  return true
}

/* ─────────────────────────────── Invites ─────────────────────────────── */

export async function findValidInvite(token: string) {
  const [invite] = await db
    .select({
      id: schema.invites.id,
      email: schema.invites.email,
      role: schema.invites.role,
      workspaceId: schema.invites.workspaceId,
      workspaceName: schema.workspaces.name,
    })
    .from(schema.invites)
    .innerJoin(schema.workspaces, eq(schema.workspaces.id, schema.invites.workspaceId))
    .where(
      and(
        eq(schema.invites.tokenHash, sha256(token)),
        isNull(schema.invites.acceptedAt),
        isNull(schema.invites.revokedAt),
        gt(schema.invites.expiresAt, new Date())
      )
    )
    .limit(1)
  return invite ?? null
}

/** Adds the person to the workspace (and to every inbox, so they can start helping straight away). */
export async function joinWorkspace(input: { inviteId: string; workspaceId: string; userId: string; role: "admin" | "agent" }) {
  await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(schema.invites)
      .set({ acceptedAt: new Date() })
      .where(and(eq(schema.invites.id, input.inviteId), isNull(schema.invites.acceptedAt)))
      .returning({ id: schema.invites.id })
    if (!claimed) throw new Error("Invite already used")
    await tx
      .insert(schema.memberships)
      .values({ workspaceId: input.workspaceId, userId: input.userId, role: input.role })
      .onConflictDoNothing()
    const inboxRows = await tx
      .select({ id: schema.inboxes.id })
      .from(schema.inboxes)
      .where(eq(schema.inboxes.workspaceId, input.workspaceId))
    if (inboxRows.length) {
      await tx
        .insert(schema.inboxMembers)
        .values(inboxRows.map((inbox) => ({ inboxId: inbox.id, userId: input.userId })))
        .onConflictDoNothing()
    }
  })
}

export async function registerFromInvite(input: { name: string; email: string; password: string }) {
  const [user] = await db
    .insert(schema.users)
    .values({
      email: normalizeEmail(input.email),
      name: input.name.trim(),
      passwordHash: await hashPassword(input.password),
      lastLoginAt: new Date(),
    })
    .returning({ id: schema.users.id })
  return user.id
}
