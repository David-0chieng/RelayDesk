import { z } from "zod"

import { json, readJson, route } from "@/lib/server/api"
import { agentContext } from "@/lib/server/app-context"
import { contactDetail, mergeContacts } from "@/lib/server/services/contacts"

/** Merge another customer (the duplicate) into this one. */
export const POST = route<{ id: string }>(async (request, { params }) => {
  const { session, visible } = await agentContext(request)
  const { id } = await params
  const { duplicateId } = await readJson(request, z.object({ duplicateId: z.uuid() }))
  // Both must be visible to the person merging.
  await Promise.all([contactDetail(session, visible, id), contactDetail(session, visible, duplicateId)])
  return json(await mergeContacts(session.workspace.id, id, duplicateId))
})
