import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { json, parse, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { db, schema } from "@/lib/server/db"
import { deleteAutomationRule, saveAutomationRule } from "@/lib/server/services/admin"
import { ruleSchema } from "@/lib/server/settings-schemas"

export const PATCH = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  const { id } = await params
  const body = await request.json().catch(() => null)
  // Turning a rule on or off doesn't need the whole rule.
  const toggle = z.object({ enabled: z.boolean() }).strict().safeParse(body)
  if (toggle.success) {
    await db
      .update(schema.automationRules)
      .set({ enabled: toggle.data.enabled })
      .where(and(eq(schema.automationRules.id, id), eq(schema.automationRules.workspaceId, session.workspace.id)))
    return json({ ok: true })
  }
  await saveAutomationRule(session.workspace.id, id, parse(ruleSchema, body))
  return json({ ok: true })
})

export const DELETE = route<{ id: string }>(async (request, { params }) => {
  const { session } = await agentContext(request, { admin: true })
  await deleteAutomationRule(session.workspace.id, (await params).id)
  return json({ ok: true })
})
