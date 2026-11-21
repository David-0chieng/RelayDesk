import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { updateWorkspace } from "@/lib/server/services/admin"
import { DEMO_LIMITS, blockInDemo } from "@/lib/server/demo/guard"

const time = z.string().regex(/^\d{2}:\d{2}$/, "Use a time like 09:00.")
const settings = z
  .object({
    businessHours: z.object({
      enabled: z.boolean(),
      days: z.array(z.object({ day: z.number().int().min(0).max(6), open: z.boolean(), start: time, end: time })).length(7),
    }),
    awayMessage: z.object({ enabled: z.boolean(), text: z.string().trim().min(1).max(1000) }),
    greeting: z.object({ enabled: z.boolean(), text: z.string().trim().min(1).max(1000) }),
    csat: z.object({ enabled: z.boolean(), question: z.string().trim().min(1).max(200) }),
    autoAssign: z.object({ enabled: z.boolean(), maxOpenPerAgent: z.number().int().min(1).max(500).nullable() }),
    autoResolve: z.object({ enabled: z.boolean(), afterHours: z.number().int().min(1).max(2160), message: z.string().max(1000) }),
    defaultSlaPolicyId: z.uuid().nullable(),
    helpCenter: z.object({
      enabled: z.boolean(),
      title: z.string().trim().min(1).max(80),
      intro: z.string().max(300),
      accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
  })
  .partial()

export const PATCH = route(async (request) => {
  const { session } = await agentContext(request, { admin: true })
  const input = await readJson(
    request,
    z.object({ name: z.string().trim().min(2, "Give your workspace a name.").max(60).optional(), timezone: z.string().max(60).optional(), settings: settings.optional() })
  )
  if (input.name !== undefined && input.name !== session.workspace.name) blockInDemo(session.workspace, DEMO_LIMITS.rename)
  await updateWorkspace(session.workspace.id, input)
  return json({ ok: true })
})
