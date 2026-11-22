import { llmsIndex } from "@/lib/docs/export"

export const dynamic = "force-static"

/** An index of the docs for AI assistants, in the llms.txt format (llmstxt.org). */
export function GET() {
  return new Response(llmsIndex(), { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
