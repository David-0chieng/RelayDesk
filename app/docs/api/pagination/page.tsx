import Link from "next/link"

import { CodeTabs, JsonExample, RequestExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Param, Params } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { messagesBackwards, pageThroughNode, pageThroughPython } from "@/lib/docs/snippets"
import { apiBaseUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/api/pagination")

export default function PaginationPage() {
  return (
    <DocsArticle
      href="/docs/api/pagination"
      lead="Lists of conversations and customers come in numbered pages. A conversation's messages come in batches that you walk back through, newest first."
    >
      <H2 id="pages">Pages</H2>
      <p>
        <Link href="/docs/api/conversations#list">List conversations</Link> and <Link href="/docs/api/contacts#list">list customers</Link> take two
        parameters:
      </p>
      <Params>
        <Param name="page" type="integer" defaultValue="1">
          Which page, starting at 1.
        </Param>
        <Param name="pageSize" type="integer" defaultValue="25">
          How many items per page, from 1 to 100.
        </Param>
      </Params>
      <p>The response tells you how many there are in total, so you know when to stop:</p>
      <JsonExample
        value={{ items: ["…25 conversations…"], total: 117, page: 1, pageSize: 25 }}
        title="Response"
      />
      <Params>
        <Param name="items" type="array">
          This page&apos;s items. Empty when you ask for a page past the end.
        </Param>
        <Param name="total" type="integer">
          How many items match your filters, across all pages.
        </Param>
        <Param name="page" type="integer">
          The page you asked for.
        </Param>
        <Param name="pageSize" type="integer">
          The page size used.
        </Param>
      </Params>

      <H3 id="every-page">Getting every page</H3>
      <p>
        Keep asking for the next page until you have <code>total</code> items. These examples read <code>RELAYDESK_API_URL</code>, set to{" "}
        <code>{apiBaseUrl()}</code>:
      </p>
      <CodeTabs
        tabs={[
          { label: "Node.js", lang: "js", code: pageThroughNode },
          { label: "Python", lang: "python", code: pageThroughPython },
        ]}
      />
      <Callout type="note" title="Lists can change while you page through them">
        If a conversation arrives while you&apos;re on page 3, everything after it shifts along by one, and you may see an item twice. Sort by something that
        doesn&apos;t change (<code>sort=oldest</code> for conversations, <code>sort=newest</code> for customers) and skip IDs you&apos;ve already seen. For
        changes as they happen, use <Link href="/docs/webhooks">webhooks</Link> instead.
      </Callout>

      <H2 id="messages">Messages</H2>
      <p>
        <Link href="/docs/api/messages#list">List messages</Link> returns a conversation&apos;s newest messages, in the order they were sent, and{" "}
        <code>hasMore</code> when there are older ones. To go further back, pass the ID of the oldest message you have as <code>before</code>.
      </p>
      <Params>
        <Param name="limit" type="integer" defaultValue="60">
          How many messages, from 1 to 200.
        </Param>
        <Param name="before" type="string">
          A message ID. You get the messages sent before it.
        </Param>
      </Params>
      <RequestExample request={{ method: "GET", path: "/conversations/42/messages", query: { limit: 50, before: "71a9a5b2-a573-4c93-a839-330389513736" } }} />
      <p>To load a whole conversation:</p>
      <CodeTabs tabs={[{ label: "Node.js", lang: "js", code: messagesBackwards }]} />
    </DocsArticle>
  )
}
