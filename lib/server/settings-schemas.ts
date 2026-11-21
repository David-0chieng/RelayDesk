import { z } from "zod"

/** Request bodies for the settings API (route files may only export handlers). */

export const teamSchema = z.object({
  name: z.string().trim().min(1, "Give the team a name.").max(60),
  description: z.string().max(300).default(""),
  autoAssign: z.boolean().default(true),
  memberIds: z.array(z.uuid()).max(500).default([]),
})

export const labelSchema = z.object({
  name: z.string().trim().min(1, "Give the label a name.").max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour."),
  description: z.string().max(200).default(""),
})

export const cannedSchema = z.object({
  shortCode: z.string().trim().min(1, "Add a short code.").max(40),
  content: z.string().trim().min(1, "Write the reply.").max(5000),
  pinned: z.boolean().default(false),
})

const minutes = z.number().int().min(1).max(60 * 24 * 90).nullable()
export const slaSchema = z.object({
  name: z.string().trim().min(1, "Give the policy a name.").max(60),
  description: z.string().max(300).default(""),
  firstResponseMinutes: minutes,
  nextResponseMinutes: minutes,
  resolutionMinutes: minutes,
  businessHoursOnly: z.boolean().default(true),
})

export const ruleSchema = z.object({
  name: z.string().trim().min(1, "Give the rule a name.").max(80),
  description: z.string().max(300).default(""),
  event: z.enum(["conversation_created", "message_created", "conversation_updated", "conversation_resolved"]),
  conditions: z
    .array(
      z.object({
        attribute: z.string().max(40),
        operator: z.enum(["equal_to", "not_equal_to", "contains", "does_not_contain", "is_present", "is_not_present", "starts_with"]),
        values: z.array(z.string().max(500)).max(20).default([]),
        join: z.enum(["and", "or"]).optional(),
      })
    )
    .max(20),
  actions: z
    .array(
      z.object({
        type: z.enum(["assign_agent", "assign_team", "add_label", "remove_label", "change_status", "change_priority", "snooze", "send_message", "add_note", "mute", "apply_sla"]),
        params: z.array(z.string().max(5000)).max(20).default([]),
      })
    )
    .max(20),
  enabled: z.boolean().default(true),
})

export const webhookSchema = z.object({
  url: z.string().trim().min(8, "Enter the URL.").max(500),
  description: z.string().max(200).default(""),
  events: z.array(z.string().max(40)).min(1, "Pick at least one event.").max(20),
  enabled: z.boolean().default(true),
})

export const articleSchema = z.object({
  title: z.string().trim().min(1, "Give the article a title.").max(160),
  slug: z.string().trim().max(80).optional(),
  categoryId: z.uuid().nullable().optional(),
  excerpt: z.string().max(300).optional(),
  body: z.string().max(200_000).default(""),
  status: z.enum(["draft", "published"]).default("draft"),
})

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Give the category a name.").max(60),
  description: z.string().max(300).default(""),
})

export const macroSchema = z.object({
  name: z.string().trim().min(1, "Give the macro a name.").max(80),
  visibility: z.enum(["personal", "shared"]).default("personal"),
  actions: ruleSchema.shape.actions.min(1, "Add at least one action."),
})

/** Editing replaces the whole macro, so nothing falls back to a default (a shared macro mustn't quietly turn personal). */
export const macroPatchSchema = macroSchema.extend({ visibility: z.enum(["personal", "shared"]) })

export const folderSchema = z.object({
  name: z.string().trim().min(1, "Give the folder a name.").max(60),
  filters: z.record(z.string().max(20), z.string().max(200)).default({}),
})

/** Rename, or save new filters: whatever is left out stays as it is. (`.partial()` would still apply the defaults.) */
export const folderPatchSchema = z.object({
  name: folderSchema.shape.name.optional(),
  filters: z.record(z.string().max(20), z.string().max(200)).optional(),
})

const apiAccess = z.enum(["none", "read", "write"])
export const apiKeyPermissionsSchema = z.object({ conversations: apiAccess, contacts: apiAccess })

export const apiKeyCreateSchema = z.object({
  name: z.string().trim().min(1, "Name the key.").max(60),
  permissions: apiKeyPermissionsSchema.default({ conversations: "write", contacts: "write" }),
  /** Null for a key that doesn't expire. */
  expiresInDays: z.number().int().min(1).max(366).nullable().default(null),
})

export const apiKeyUpdateSchema = z.object({
  name: z.string().trim().min(1, "Name the key.").max(60).optional(),
  permissions: apiKeyPermissionsSchema.optional(),
})

/** How long the old secret keeps working after a roll: 0 ends it straight away. */
export const apiKeyRollSchema = z.object({ keepOldForHours: z.union([z.literal(0), z.literal(1), z.literal(24), z.literal(72), z.literal(168)]).default(24) })
export const webhookRollSchema = z.object({ keepOldForHours: z.union([z.literal(0), z.literal(24)]).default(24) })
