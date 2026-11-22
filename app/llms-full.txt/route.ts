import { llmsFull } from "@/lib/docs/export"

export const dynamic = "force-static"

/** Every docs page as Markdown in one file, for AI assistants that read whole sites. */
export function GET() {
  return new Response(llmsFull(), { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
