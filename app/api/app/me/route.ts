import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { AVAILABILITY, DEFAULT_NOTIFICATION_PREFS } from "@/lib/shared/types"
import { badRequest, json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { db, schema } from "@/lib/server/db"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"
import { publishNow } from "@/lib/server/realtime/publish"
import { loadMembers } from "@/lib/server/services/context"
import { agentDTO } from "@/lib/server/services/serialize"

const prefs = z
  .object({
    assigned: z.boolean(),
    mention: z.boolean(),
    newMessage: z.boolean(),
    slaBreach: z.boolean(),
    email: z.boolean(),
    sound: z.boolean(),
    desktop: z.boolean(),
  })
  .partial()

const patchSchema = z.object({
  availability: z.enum(AVAILABILITY).optional(),
  name: z.string().trim().min(1, "Enter your name.").max(80).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  avatarFileId: z.uuid().nullable().optional(),
  notificationPrefs: prefs.optional(),
})

/** Your own profile, availability and notification settings. */
export const PATCH = route(async (request) => {
  const { session, me } = await agentContext(request)
  const patch = await readJson(request, patchSchema)
  const workspaceId = session.workspace.id
  const identityChanged =
    (patch.name !== undefined && patch.name !== me.name) ||
    (patch.jobTitle !== undefined && patch.jobTitle !== me.jobTitle) ||
    (patch.phone !== undefined && patch.phone !== me.phone) ||
    (patch.avatarFileId !== undefined && patch.avatarFileId !== me.avatarFileId)
  if (identityChanged) blockInDemo(session.workspace, DEMO_LIMITS.profile)

  if (patch.avatarFileId) {
    const [file] = await db
      .select()
      .from(schema.files)
      .where(and(eq(schema.files.id, patch.avatarFileId), eq(schema.files.workspaceId, workspaceId), eq(schema.files.uploadedByUserId, me.id)))
    if (!file || !/^image\/(png|jpe?g|gif|webp)$/.test(file.contentType)) throw badRequest("Choose a PNG, JPG, GIF or WebP image.")
  }

  const userChanges: Partial<typeof schema.users.$inferInsert> = {}
  if (patch.name !== undefined) userChanges.name = patch.name
  if (patch.jobTitle !== undefined) userChanges.jobTitle = patch.jobTitle
  if (patch.phone !== undefined) userChanges.phone = patch.phone
  if (patch.avatarFileId !== undefined) userChanges.avatarFileId = patch.avatarFileId
  if (Object.keys(userChanges).length) await db.update(schema.users).set(userChanges).where(eq(schema.users.id, me.id))

  const membershipChanges: Partial<typeof schema.memberships.$inferInsert> = {}
  if (patch.availability) membershipChanges.availability = patch.availability
  if (patch.notificationPrefs) membershipChanges.notificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...me.notificationPrefs, ...patch.notificationPrefs }
  if (Object.keys(membershipChanges).length) {
    await db
      .update(schema.memberships)
      .set(membershipChanges)
      .where(and(eq(schema.memberships.workspaceId, workspaceId), eq(schema.memberships.userId, me.id)))
  }

  const updated = (await loadMembers(workspaceId)).find((member) => member.id === me.id)!
  const dto = agentDTO(updated)
  await publishNow(workspaceId, [{ audience: "agents", type: "agent.updated", payload: dto as unknown as Record<string, unknown> }])
  return json({ ...dto, phone: updated.phone, notificationPrefs: updated.notificationPrefs })
})
