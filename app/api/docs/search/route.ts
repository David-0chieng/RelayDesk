import { buildSearchIndex } from "@/lib/docs/search"

export const dynamic = "force-static"

/** Everything the docs search looks through, loaded the first time someone opens it. */
export function GET() {
  return Response.json(buildSearchIndex(), { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=86400" } })
}
