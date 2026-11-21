import { db, schema } from "@/lib/server/db"
import { safeEqual } from "@/lib/server/crypto"
import { demoEnabled } from "@/lib/server/demo/accounts"
import { removeDemoWorkspaces } from "@/lib/server/demo/seed"
import { maybeRunTick, pruneOldData } from "@/lib/server/services/tick"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/**
 * Scheduled by vercel.json. Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * Also safe to call from any other scheduler with the same header.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const header = request.headers.get("authorization") ?? ""
  if (!secret || !safeEqual(header, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 })

  const started = Date.now()
  if (!demoEnabled()) await removeDemoWorkspaces()
  const workspaces = await db.select({ id: schema.workspaces.id }).from(schema.workspaces)
  let ran = 0
  for (const workspace of workspaces) {
    if (Date.now() - started > 240_000) break
    if (await maybeRunTick(workspace.id)) ran++
  }
  await pruneOldData()
  return Response.json({ workspaces: workspaces.length, ran, ms: Date.now() - started })
}
