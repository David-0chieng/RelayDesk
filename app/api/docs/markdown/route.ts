import { pageMarkdown } from "@/lib/docs/export"

/**
 * The Markdown copy of a docs page. next.config.ts rewrites /docs/<path>.md (and /docs.md) here, and
 * so does any /docs request that asks for text/markdown.
 */
export function GET(request: Request) {
  const url = new URL(request.url)
  // After a rewrite, request.url is still the address that was asked for (/docs/x.md). Rewrites match
  // case-insensitively, so anything that isn't exactly a docs address is a 404, like the HTML page.
  const asked = url.pathname === "/api/docs/markdown" ? (url.searchParams.get("path") ?? "").replace(/^\/+|\/+$/g, "") : /^\/docs(?:\/([a-z0-9/-]+?))?(?:\.md)?\/?$/.exec(url.pathname)?.[1] ?? (/^\/docs(?:\.md)?\/?$/.test(url.pathname) ? "" : null)
  const markdown = asked !== null && /^[a-z0-9/-]*$/.test(asked) ? pageMarkdown(asked ? `/docs/${asked}` : "/docs") : null
  const headers = { "Content-Type": "text/markdown; charset=utf-8", Vary: "Accept" }
  if (!markdown) {
    return new Response("There's no docs page at this address.\n\nEvery page is listed in /llms.txt.\n", { status: 404, headers })
  }
  return new Response(markdown, {
    headers: { ...headers, "Cache-Control": "public, max-age=300, stale-while-revalidate=86400", "X-Robots-Tag": "noindex" },
  })
}
