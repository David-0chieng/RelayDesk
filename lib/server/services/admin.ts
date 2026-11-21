import "server-only"

import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm"

import { ACTIONS, AUTOMATION_EVENTS, CONDITION_ATTRIBUTES, type Action, type AutomationEvent, type Condition } from "@/lib/shared/automation"
import { DEFAULT_WORKSPACE_SETTINGS, type Role, type WorkspaceSettings } from "@/lib/shared/types"

import { badRequest, forbidden, notFound } from "../api"
import { workspaceSettings } from "../auth/session"
import { encryptJson, randomToken, sha256 } from "../crypto"
import { db, schema } from "../db"
import { appUrl } from "../env"
import { sendSystemEmail, simpleEmailHtml, systemMailConfigured } from "../mail"
import { publishNow } from "../realtime/publish"
import { avatarUrl } from "./serialize"
import { assertPublicUrl, WEBHOOK_EVENTS } from "./webhooks"

/** Tells every open dashboard to reload names, inboxes, labels and settings. */
export const workspaceChanged = (workspaceId: string, section: string) =>
  publishNow(workspaceId, [{ audience: "agents", type: "workspace.updated", payload: { section } }])

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" && error !== null && ("code" in error ? error.code === "23505" : "cause" in error && (error.cause as { code?: string })?.code === "23505")

/* ───────────── Workspace ───────────── */

function validTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

export async function updateWorkspace(
  workspaceId: string,
  input: { name?: string; timezone?: string; settings?: Partial<WorkspaceSettings> }
) {
  const [current] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, workspaceId))
  if (!current) throw notFound("This workspace")
  const changes: Partial<typeof schema.workspaces.$inferInsert> = {}
  if (input.name !== undefined) changes.name = input.name.trim().slice(0, 60)
  if (input.timezone !== undefined) {
    if (!validTimezone(input.timezone)) throw badRequest("That time zone isn't recognised.", { timezone: "Pick a time zone from the list." })
    changes.timezone = input.timezone
  }
  if (input.settings) {
    const merged = workspaceSettings({ ...workspaceSettings(current.settings), ...input.settings })
    for (const day of merged.businessHours.days) {
      if (!/^\d{2}:\d{2}$/.test(day.start) || !/^\d{2}:\d{2}$/.test(day.end)) throw badRequest("Use times like 09:00.")
      if (day.open && day.start >= day.end) throw badRequest("Each day has to close after it opens.")
    }
    if (merged.autoResolve.afterHours < 1 || merged.autoResolve.afterHours > 24 * 90) throw badRequest("Auto-resolve after 1 hour to 90 days.")
    if (merged.defaultSlaPolicyId) {
      const [policy] = await db
        .select({ id: schema.slaPolicies.id })
        .from(schema.slaPolicies)
        .where(and(eq(schema.slaPolicies.id, merged.defaultSlaPolicyId), eq(schema.slaPolicies.workspaceId, workspaceId)))
      if (!policy) merged.defaultSlaPolicyId = null
    }
    changes.settings = merged
  }
  if (!Object.keys(changes).length) return
  await db.update(schema.workspaces).set(changes).where(eq(schema.workspaces.id, workspaceId))
  await workspaceChanged(workspaceId, "workspace")
}

export { DEFAULT_WORKSPACE_SETTINGS }

/* ───────────── Members & invites ───────────── */

export async function listMembers(workspaceId: string) {
  const rows = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      jobTitle: schema.users.jobTitle,
      avatarFileId: schema.users.avatarFileId,
      role: schema.memberships.role,
      availability: schema.memberships.availability,
      lastSeenAt: schema.memberships.lastSeenAt,
      joinedAt: schema.memberships.createdAt,
    })
    .from(schema.memberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
    .where(eq(schema.memberships.workspaceId, workspaceId))
    .orderBy(asc(schema.users.name))
  const invites = await db
    .select({ id: schema.invites.id, email: schema.invites.email, role: schema.invites.role, createdAt: schema.invites.createdAt, expiresAt: schema.invites.expiresAt })
    .from(schema.invites)
    .where(
      and(
        eq(schema.invites.workspaceId, workspaceId),
        isNull(schema.invites.acceptedAt),
        isNull(schema.invites.revokedAt),
        sql`${schema.invites.expiresAt} > now()`
      )
    )
    .orderBy(desc(schema.invites.createdAt))
  return {
    members: rows.map((row) => ({
      ...row,
      avatarUrl: avatarUrl(row.avatarFileId),
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
      joinedAt: row.joinedAt.toISOString(),
    })),
    invites: invites.map((invite) => ({ ...invite, createdAt: invite.createdAt.toISOString(), expiresAt: invite.expiresAt.toISOString() })),
  }
}

async function adminCount(workspaceId: string) {
  return db.$count(schema.memberships, and(eq(schema.memberships.workspaceId, workspaceId), eq(schema.memberships.role, "admin")))
}

export async function setMemberRole(workspaceId: string, actorId: string, userId: string, role: Role) {
  const [membership] = await db
    .select()
    .from(schema.memberships)
    .where(and(eq(schema.memberships.workspaceId, workspaceId), eq(schema.memberships.userId, userId)))
  if (!membership) throw notFound("That person")
  if (membership.role === role) return
  if (membership.role === "admin" && (await adminCount(workspaceId)) <= 1) throw badRequest("A workspace needs at least one admin.")
  if (userId === actorId && role !== "admin") throw badRequest("Ask another admin to change your own role.")
  await db.update(schema.memberships).set({ role }).where(eq(schema.memberships.id, membership.id))
  await workspaceChanged(workspaceId, "members")
}

/** Removes someone from the workspace. Their conversations go back to Unassigned. */
export async function removeMember(workspaceId: string, actorId: string, userId: string) {
  if (userId === actorId) throw badRequest("You can't remove yourself.")
  const [membership] = await db
    .select()
    .from(schema.memberships)
    .where(and(eq(schema.memberships.workspaceId, workspaceId), eq(schema.memberships.userId, userId)))
  if (!membership) throw notFound("That person")
  if (membership.role === "admin" && (await adminCount(workspaceId)) <= 1) throw badRequest("A workspace needs at least one admin.")
  await db.transaction(async (tx) => {
    await tx
      .update(schema.conversations)
      .set({ assigneeId: null })
      .where(and(eq(schema.conversations.workspaceId, workspaceId), eq(schema.conversations.assigneeId, userId), ne(schema.conversations.status, "resolved")))
    const inboxIds = (await tx.select({ id: schema.inboxes.id }).from(schema.inboxes).where(eq(schema.inboxes.workspaceId, workspaceId))).map((row) => row.id)
    for (const inboxId of inboxIds) {
      await tx.delete(schema.inboxMembers).where(and(eq(schema.inboxMembers.inboxId, inboxId), eq(schema.inboxMembers.userId, userId)))
    }
    const teamIds = (await tx.select({ id: schema.teams.id }).from(schema.teams).where(eq(schema.teams.workspaceId, workspaceId))).map((row) => row.id)
    for (const teamId of teamIds) {
      await tx.delete(schema.teamMembers).where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId)))
    }
    await tx.delete(schema.memberships).where(eq(schema.memberships.id, membership.id))
    await tx.delete(schema.macros).where(and(eq(schema.macros.workspaceId, workspaceId), eq(schema.macros.ownerId, userId)))
    await tx.delete(schema.savedViews).where(and(eq(schema.savedViews.workspaceId, workspaceId), eq(schema.savedViews.userId, userId)))
    // Sign them out of this workspace everywhere.
    await tx.delete(schema.sessions).where(and(eq(schema.sessions.userId, userId), eq(schema.sessions.workspaceId, workspaceId)))
  })
  await workspaceChanged(workspaceId, "members")
}

const INVITE_DAYS = 7

export async function createInvite(workspace: { id: string; name: string }, inviter: { id: string; name: string }, input: { email: string; role: Role }) {
  const email = input.email.trim().toLowerCase()
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .innerJoin(schema.memberships, and(eq(schema.memberships.userId, schema.users.id), eq(schema.memberships.workspaceId, workspace.id)))
    .where(sql`lower(${schema.users.email}) = ${email}`)
  if (existing) throw badRequest("They're already in this workspace.", { email: "Already a member." })
  // A new invite replaces any earlier one for the same address.
  await db
    .update(schema.invites)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.invites.workspaceId, workspace.id), eq(schema.invites.email, email), isNull(schema.invites.acceptedAt), isNull(schema.invites.revokedAt)))
  const token = randomToken(24)
  await db.insert(schema.invites).values({
    workspaceId: workspace.id,
    email,
    role: input.role,
    tokenHash: sha256(token),
    invitedById: inviter.id,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
  })
  const link = `${appUrl()}/invite/${token}`
  let emailed = false
  if (systemMailConfigured()) {
    emailed = await sendSystemEmail({
      to: email,
      subject: `${inviter.name} invited you to ${workspace.name} on RelayDesk`,
      text: `${inviter.name} invited you to answer customer conversations with the ${workspace.name} team.\n\nAccept the invite (valid for ${INVITE_DAYS} days): ${link}`,
      html: simpleEmailHtml({
        heading: `Join ${workspace.name} on RelayDesk`,
        paragraphs: [`${inviter.name} invited you to answer customer conversations with the ${workspace.name} team.`, `The invite is valid for ${INVITE_DAYS} days.`],
        action: { label: "Accept the invite", url: link },
      }),
    }).catch((error) => {
      console.error("[invite] email failed:", error)
      return false
    })
  }
  await workspaceChanged(workspace.id, "members")
  return { link, emailed }
}

export async function revokeInvite(workspaceId: string, inviteId: string) {
  await db
    .update(schema.invites)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.invites.id, inviteId), eq(schema.invites.workspaceId, workspaceId)))
}

/* ───────────── Teams ───────────── */

async function validMemberIds(workspaceId: string, ids: string[]) {
  if (!ids.length) return []
  const rows = await db
    .select({ userId: schema.memberships.userId })
    .from(schema.memberships)
    .where(eq(schema.memberships.workspaceId, workspaceId))
  const allowed = new Set(rows.map((row) => row.userId))
  return [...new Set(ids)].filter((id) => allowed.has(id))
}

export async function saveTeam(
  workspaceId: string,
  teamId: string | null,
  input: { name: string; description?: string; autoAssign?: boolean; memberIds?: string[] }
) {
  const name = input.name.trim().slice(0, 60)
  if (!name) throw badRequest("Give the team a name.", { name: "Required." })
  try {
    return await db.transaction(async (tx) => {
      let id = teamId
      if (id) {
        const [updated] = await tx
          .update(schema.teams)
          .set({ name, description: input.description?.trim() ?? "", autoAssign: input.autoAssign ?? true })
          .where(and(eq(schema.teams.id, id), eq(schema.teams.workspaceId, workspaceId)))
          .returning({ id: schema.teams.id })
        if (!updated) throw notFound("That team")
      } else {
        const [created] = await tx
          .insert(schema.teams)
          .values({ workspaceId, name, description: input.description?.trim() ?? "", autoAssign: input.autoAssign ?? true })
          .returning({ id: schema.teams.id })
        id = created.id
      }
      if (input.memberIds) {
        const members = await validMemberIds(workspaceId, input.memberIds)
        await tx.delete(schema.teamMembers).where(eq(schema.teamMembers.teamId, id!))
        if (members.length) await tx.insert(schema.teamMembers).values(members.map((userId) => ({ teamId: id!, userId })))
      }
      return id!
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw badRequest("There's already a team with that name.", { name: "Name taken." })
    throw error
  } finally {
    await workspaceChanged(workspaceId, "teams")
  }
}

export async function deleteTeam(workspaceId: string, teamId: string) {
  await db.delete(schema.teams).where(and(eq(schema.teams.id, teamId), eq(schema.teams.workspaceId, workspaceId)))
  await workspaceChanged(workspaceId, "teams")
}

/* ───────────── Labels ───────────── */

export async function saveLabel(workspaceId: string, labelId: string | null, input: { name: string; color: string; description?: string }) {
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 40)
  if (!name) throw badRequest("Give the label a name.", { name: "Required." })
  if (!/^#[0-9a-f]{6}$/i.test(input.color)) throw badRequest("Pick a colour.", { color: "Use a colour like #2563eb." })
  let id: string
  try {
    if (labelId) {
      const [updated] = await db
        .update(schema.labels)
        .set({ name, color: input.color.toLowerCase(), description: input.description?.trim() ?? "" })
        .where(and(eq(schema.labels.id, labelId), eq(schema.labels.workspaceId, workspaceId)))
        .returning({ id: schema.labels.id })
      if (!updated) throw notFound("That label")
      id = updated.id
    } else {
      const [created] = await db
        .insert(schema.labels)
        .values({ workspaceId, name, color: input.color.toLowerCase(), description: input.description?.trim() ?? "" })
        .returning({ id: schema.labels.id })
      id = created.id
    }
  } catch (error) {
    if (isUniqueViolation(error)) throw badRequest("There's already a label with that name.", { name: "Name taken." })
    throw error
  }
  await workspaceChanged(workspaceId, "labels")
  return id
}

export async function deleteLabel(workspaceId: string, labelId: string) {
  await db.delete(schema.labels).where(and(eq(schema.labels.id, labelId), eq(schema.labels.workspaceId, workspaceId)))
  await workspaceChanged(workspaceId, "labels")
}

/* ───────────── Saved replies ───────────── */

export async function saveCannedResponse(workspaceId: string, id: string | null, input: { shortCode: string; content: string; pinned?: boolean }) {
  const shortCode = input.shortCode.trim().replace(/^\/+/, "").toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 40)
  if (!shortCode) throw badRequest("Add a short code.", { shortCode: "Letters, numbers and dashes." })
  if (!input.content.trim()) throw badRequest("Write the reply.", { content: "Required." })
  let savedId: string
  try {
    if (id) {
      const [updated] = await db
        .update(schema.cannedResponses)
        .set({ shortCode, content: input.content.trim().slice(0, 5000), pinned: input.pinned ?? false })
        .where(and(eq(schema.cannedResponses.id, id), eq(schema.cannedResponses.workspaceId, workspaceId)))
        .returning({ id: schema.cannedResponses.id })
      if (!updated) throw notFound("That saved reply")
      savedId = updated.id
    } else {
      const [created] = await db
        .insert(schema.cannedResponses)
        .values({ workspaceId, shortCode, content: input.content.trim().slice(0, 5000), pinned: input.pinned ?? false })
        .returning({ id: schema.cannedResponses.id })
      savedId = created.id
    }
  } catch (error) {
    if (isUniqueViolation(error)) throw badRequest(`“/${shortCode}” is already used.`, { shortCode: "Already used." })
    throw error
  }
  await workspaceChanged(workspaceId, "canned")
  return savedId
}

export async function deleteCannedResponse(workspaceId: string, id: string) {
  await db.delete(schema.cannedResponses).where(and(eq(schema.cannedResponses.id, id), eq(schema.cannedResponses.workspaceId, workspaceId)))
  await workspaceChanged(workspaceId, "canned")
}

/* ───────────── SLA policies ───────────── */

export async function listSlaPolicies(workspaceId: string) {
  return db.select().from(schema.slaPolicies).where(eq(schema.slaPolicies.workspaceId, workspaceId)).orderBy(asc(schema.slaPolicies.name))
}

export async function saveSlaPolicy(
  workspaceId: string,
  id: string | null,
  input: { name: string; description?: string; firstResponseMinutes: number | null; nextResponseMinutes: number | null; resolutionMinutes: number | null; businessHoursOnly: boolean }
) {
  const name = input.name.trim().slice(0, 60)
  if (!name) throw badRequest("Give the policy a name.", { name: "Required." })
  const targets = [input.firstResponseMinutes, input.nextResponseMinutes, input.resolutionMinutes]
  if (targets.every((value) => value === null)) throw badRequest("Set at least one target.")
  if (targets.some((value) => value !== null && (value < 1 || value > 60 * 24 * 90))) throw badRequest("Targets can be 1 minute to 90 days.")
  const values = {
    name,
    description: input.description?.trim() ?? "",
    firstResponseMinutes: input.firstResponseMinutes,
    nextResponseMinutes: input.nextResponseMinutes,
    resolutionMinutes: input.resolutionMinutes,
    businessHoursOnly: input.businessHoursOnly,
  }
  let savedId: string
  if (id) {
    const [updated] = await db
      .update(schema.slaPolicies)
      .set(values)
      .where(and(eq(schema.slaPolicies.id, id), eq(schema.slaPolicies.workspaceId, workspaceId)))
      .returning({ id: schema.slaPolicies.id })
    if (!updated) throw notFound("That policy")
    savedId = updated.id
  } else {
    const [created] = await db.insert(schema.slaPolicies).values({ workspaceId, ...values }).returning({ id: schema.slaPolicies.id })
    savedId = created.id
  }
  await workspaceChanged(workspaceId, "sla")
  return savedId
}

export async function deleteSlaPolicy(workspaceId: string, id: string) {
  await db.delete(schema.slaPolicies).where(and(eq(schema.slaPolicies.id, id), eq(schema.slaPolicies.workspaceId, workspaceId)))
  await workspaceChanged(workspaceId, "sla")
}

/* ───────────── Automation rules ───────────── */

export async function listAutomationRules(workspaceId: string) {
  return db.select().from(schema.automationRules).where(eq(schema.automationRules.workspaceId, workspaceId)).orderBy(asc(schema.automationRules.createdAt))
}

function cleanRule(input: { conditions: Condition[]; actions: Action[] }) {
  const attributes = new Map(CONDITION_ATTRIBUTES.map((attribute) => [attribute.key, attribute]))
  const conditions = input.conditions.map((condition, index) => {
    const attribute = attributes.get(condition.attribute)
    if (!attribute) throw badRequest("One of the conditions isn't recognised.")
    if (!attribute.operators.includes(condition.operator)) throw badRequest(`“${attribute.label}” can't use that comparison.`)
    const needsValue = condition.operator !== "is_present" && condition.operator !== "is_not_present"
    const values = condition.values.map((value) => String(value).trim().slice(0, 500)).filter(Boolean).slice(0, 20)
    if (needsValue && !values.length) throw badRequest(`Fill in a value for “${attribute.label}”.`)
    return { attribute: condition.attribute, operator: condition.operator, values: needsValue ? values : [], ...(index ? { join: condition.join === "or" ? ("or" as const) : ("and" as const) } : {}) }
  })
  return { conditions, actions: cleanActions(input.actions) }
}

/** Checks a list of rule or macro actions and trims their values. */
export function cleanActions(input: Action[]) {
  const known = new Map(ACTIONS.map((action) => [action.type, action]))
  if (!input.length) throw badRequest("Add at least one action.")
  return input.map((action) => {
    const definition = known.get(action.type)
    if (!definition) throw badRequest("One of the actions isn't recognised.")
    const params = action.params.map((value) => String(value).slice(0, 5000)).filter((value) => value.trim()).slice(0, 20)
    if (definition.input !== "none" && !params.length) throw badRequest(`Fill in “${definition.label}”.`)
    return { type: action.type, params }
  })
}

export async function saveAutomationRule(
  workspaceId: string,
  id: string | null,
  input: { name: string; description?: string; event: AutomationEvent; conditions: Condition[]; actions: Action[]; enabled: boolean }
) {
  const name = input.name.trim().slice(0, 80)
  if (!name) throw badRequest("Give the rule a name.", { name: "Required." })
  if (!AUTOMATION_EVENTS.some((event) => event.value === input.event)) throw badRequest("Choose when the rule runs.")
  const { conditions, actions } = cleanRule(input)
  const values = { name, description: input.description?.trim() ?? "", event: input.event, conditions, actions, enabled: input.enabled }
  if (id) {
    const [updated] = await db
      .update(schema.automationRules)
      .set(values)
      .where(and(eq(schema.automationRules.id, id), eq(schema.automationRules.workspaceId, workspaceId)))
      .returning({ id: schema.automationRules.id })
    if (!updated) throw notFound("That rule")
  } else {
    await db.insert(schema.automationRules).values({ workspaceId, ...values })
  }
}

export async function deleteAutomationRule(workspaceId: string, id: string) {
  await db.delete(schema.automationRules).where(and(eq(schema.automationRules.id, id), eq(schema.automationRules.workspaceId, workspaceId)))
}

/* ───────────── Webhooks & API keys ───────────── */

export async function listWebhooks(workspaceId: string) {
  const rows = await db.select().from(schema.webhooks).where(eq(schema.webhooks.workspaceId, workspaceId)).orderBy(asc(schema.webhooks.createdAt))
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    description: row.description,
    events: row.events,
    enabled: row.enabled,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    lastDeliveredAt: row.lastDeliveredAt?.toISOString() ?? null,
  }))
}

export async function saveWebhook(workspaceId: string, id: string | null, input: { url: string; description?: string; events: string[]; enabled: boolean }) {
  const url = input.url.trim()
  try {
    await assertPublicUrl(url)
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : "Use a public https:// address.", { url: "Use a public https:// address." })
  }
  const events = input.events.filter((event) => (WEBHOOK_EVENTS as readonly string[]).includes(event))
  if (!events.length) throw badRequest("Pick at least one event.")
  if (id) {
    const [updated] = await db
      .update(schema.webhooks)
      .set({ url, description: input.description?.trim() ?? "", events, enabled: input.enabled })
      .where(and(eq(schema.webhooks.id, id), eq(schema.webhooks.workspaceId, workspaceId)))
      .returning({ id: schema.webhooks.id })
    if (!updated) throw notFound("That webhook")
    return { secret: null }
  }
  const secret = `whsec_${randomToken(24)}`
  await db.insert(schema.webhooks).values({ workspaceId, url, description: input.description?.trim() ?? "", events, enabled: input.enabled, secret: encryptJson(secret) })
  // Shown once; it's stored encrypted and used to sign every delivery.
  return { secret }
}

export async function deleteWebhook(workspaceId: string, id: string) {
  await db.delete(schema.webhooks).where(and(eq(schema.webhooks.id, id), eq(schema.webhooks.workspaceId, workspaceId)))
}

export async function listApiKeys(workspaceId: string) {
  const rows = await db
    .select({ key: schema.apiKeys, creator: schema.users.name })
    .from(schema.apiKeys)
    .leftJoin(schema.users, eq(schema.users.id, schema.apiKeys.createdById))
    .where(and(eq(schema.apiKeys.workspaceId, workspaceId), isNull(schema.apiKeys.revokedAt)))
    .orderBy(desc(schema.apiKeys.createdAt))
  return rows.map(({ key, creator }) => ({
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    createdBy: creator,
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
  }))
}

export async function createApiKey(workspaceId: string, userId: string, name: string) {
  const label = name.trim().slice(0, 60)
  if (!label) throw badRequest("Name the key after what uses it.", { name: "Required." })
  const token = `rdk_${randomToken(30)}`
  await db.insert(schema.apiKeys).values({ workspaceId, name: label, prefix: token.slice(0, 12), tokenHash: sha256(token), createdById: userId })
  return { token }
}

export async function revokeApiKey(workspaceId: string, id: string) {
  await db
    .update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.apiKeys.id, id), eq(schema.apiKeys.workspaceId, workspaceId)))
}

export function assertAdmin(role: Role) {
  if (role !== "admin") throw forbidden("Only admins can change this.")
}
