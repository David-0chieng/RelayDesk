import Link from "next/link"

import { CodeBlock } from "@/components/docs/code"
import { DocsArticle, EndpointList, H2, H3, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { apiBaseUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/api")

export default function ApiIntroductionPage() {
  const base = apiBaseUrl()
  return (
    <DocsArticle
      href="/docs/api"
      lead="A JSON REST API for your own servers: read and update conversations, reply to customers, and keep customer profiles in sync with the rest of your business."
    >
      <H2 id="base-url">Base URL</H2>
      <CodeBlock lang="text" code={base} />
      <p>
        Every path in this reference is relative to it: <code>GET /v1/conversations</code> means <code>GET {base}/conversations</code>. Use HTTPS in production.
      </p>

      <H2 id="endpoints">Endpoints</H2>
      <EndpointList
        items={[
          { method: "GET", path: "/v1", title: "Workspace and key", href: "/docs/api/workspace" },
          { method: "GET", path: "/v1/conversations", title: "List conversations", href: "/docs/api/conversations#list" },
          { method: "POST", path: "/v1/conversations", title: "Start a conversation", href: "/docs/api/conversations#create" },
          { method: "GET", path: "/v1/conversations/:id", title: "Get a conversation", href: "/docs/api/conversations#retrieve" },
          { method: "PATCH", path: "/v1/conversations/:id", title: "Update a conversation", href: "/docs/api/conversations#update" },
          { method: "GET", path: "/v1/conversations/:id/messages", title: "List messages", href: "/docs/api/messages#list" },
          { method: "POST", path: "/v1/conversations/:id/messages", title: "Reply or add a note", href: "/docs/api/messages#create" },
          { method: "GET", path: "/v1/contacts", title: "List customers", href: "/docs/api/contacts#list" },
          { method: "POST", path: "/v1/contacts", title: "Create a customer", href: "/docs/api/contacts#create" },
          { method: "GET", path: "/v1/contacts/:id", title: "Get a customer", href: "/docs/api/contacts#retrieve" },
          { method: "PATCH", path: "/v1/contacts/:id", title: "Update a customer", href: "/docs/api/contacts#update" },
          { method: "DELETE", path: "/v1/contacts/:id", title: "Delete a customer", href: "/docs/api/contacts#delete" },
        ]}
      />

      <H2 id="requests">Requests</H2>
      <ul>
        <li>
          Authenticate every request with an API key in the <code>Authorization</code> header: <code>Bearer rdk_…</code>. See{" "}
          <Link href="/docs/api/authentication">Authentication</Link>.
        </li>
        <li>
          Send bodies as JSON with <code>Content-Type: application/json</code>. Filters and paging go in the query string.
        </li>
        <li>
          Updates use <code>PATCH</code> and change only the fields you send. They reject fields they don&apos;t know, so a typo can&apos;t quietly do nothing.
        </li>
        <li>
          <code>POST</code> requests accept an <code>Idempotency-Key</code> header, so retrying after a timeout doesn&apos;t do the same thing twice. See{" "}
          <Link href="/docs/api/idempotency">Idempotent requests</Link>.
        </li>
      </ul>

      <H2 id="responses">Responses</H2>
      <ul>
        <li>Responses are JSON. Successful creates answer <code>201 Created</code>; everything else that works answers <code>200 OK</code>.</li>
        <li>
          Lists come back as a page: <code>items</code>, <code>total</code>, <code>page</code> and <code>pageSize</code>. See{" "}
          <Link href="/docs/api/pagination">Pagination</Link>.
        </li>
        <li>
          Errors have a message for people, a <code>code</code> for your program, and a request ID. See <Link href="/docs/api/errors">Errors</Link>.
        </li>
      </ul>
      <p>
        Every response has a <code>Request-Id</code> and <code>Cache-Control: no-store</code>. When the request was made with one of your keys, it also has the
        rate limit headers:
      </p>
      <Table
        head={["Header", "What it's for"]}
        rows={[
          [<code key="h">Request-Id</code>, <>A unique ID for this request, like <code>req_beDEuzSlUnLHoJHg2kbc</code>. Log it; quote it when you ask for help.</>],
          [<code key="h">X-RateLimit-Limit</code>, "How many requests this key can make each minute."],
          [<code key="h">X-RateLimit-Remaining</code>, "How many are left in the current minute."],
          [<code key="h">X-RateLimit-Reset</code>, "When the minute ends, in Unix seconds."],
          [<code key="h">Cache-Control: no-store</code>, "Answers are never cached, by browsers or proxies."],
        ]}
      />

      <H2 id="conventions">Conventions</H2>
      <H3 id="ids">IDs</H3>
      <p>
        Everything has an <code>id</code>, a UUID. Conversations also have a <code>number</code>, the #42 your team sees in the inbox, and every conversation
        endpoint accepts either: <code>/v1/conversations/42</code> and <code>/v1/conversations/90b0d12c-…</code> are the same conversation.
      </p>
      <H3 id="timestamps">Dates and times</H3>
      <p>
        Times are ISO 8601 strings in UTC with milliseconds, like <code>2026-11-21T08:19:39.046Z</code>. When you send one, include a timezone (<code>Z</code> or an
        offset like <code>+03:00</code>).
      </p>
      <H3 id="empty-values">Empty values</H3>
      <p>
        Fields are always present. A value that isn&apos;t set is <code>null</code>; text fields that can be blank, like a customer&apos;s company, are{" "}
        <code>&quot;&quot;</code>.
      </p>
      <H3 id="acting-as-a-teammate">Acting as a teammate</H3>
      <p>
        Replies, notes and changes made with a key are shown in RelayDesk as done through the API, with the key&apos;s name. To show them as a teammate&apos;s
        instead, send <code>authorId</code> with their ID (find it with <Link href="/docs/api/workspace">GET /v1</Link>). The teammate must be able to work in
        the conversation&apos;s inbox, exactly as in the dashboard.
      </p>
      <H3 id="files">Attachments</H3>
      <p>
        Files come with a full <code>url</code> you can download without a key. The link is signed, so it can&apos;t be guessed, but anyone who has it can open
        the file: treat it like the file itself.
      </p>

      <H2 id="browsers">Calling from a browser</H2>
      <p>
        The API doesn&apos;t send CORS headers, so browsers won&apos;t let web pages call it. That&apos;s deliberate: a key in a web page is a key anyone can copy.
        Call the API from your server, and have your web pages talk to your server.
      </p>

      <H2 id="compatibility">Staying compatible</H2>
      <p>
        We add things to <code>/v1</code> without notice: new endpoints, new optional parameters, new fields in responses, new webhook events, and new error codes.
        Write your code so that&apos;s harmless: ignore fields you don&apos;t know, and handle an unfamiliar <code>code</code> by its HTTP status. Anything that
        would break working code goes in a new version, announced in the <Link href="/docs/changelog">changelog</Link>.
      </p>
    </DocsArticle>
  )
}
