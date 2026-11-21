import { DOCS_NAV } from "@/lib/docs/nav"
import { appUrl } from "@/lib/server/env"

export const dynamic = "force-static"

/** An index of the developer docs for AI assistants, in the llms.txt format (llmstxt.org). */
export function GET() {
  const base = appUrl()
  const sections = DOCS_NAV.map(
    (section) => `## ${section.title}\n\n${section.pages.map((page) => `- [${page.title}](${base}${page.href}): ${page.description}`).join("\n")}`
  )
  const text = [
    "# RelayDesk",
    "",
    "> A shared inbox for customer support across website chat, email, WhatsApp, Instagram and Facebook. These docs cover adding the chat to a website, the REST API, and webhooks.",
    "",
    `- REST API base URL: ${base}/api/v1 (send an API key as \`Authorization: Bearer rdk_…\`)`,
    `- Website chat script: ${base}/widget.js`,
    "",
    ...sections.flatMap((section) => [section, ""]),
  ].join("\n")
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
