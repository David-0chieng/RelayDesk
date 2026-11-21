import Link from "next/link"

import { CodeBlock, JsonExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { retryHelper } from "@/lib/docs/snippets"
import { apiBaseUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/api/rate-limits")

export default function RateLimitsPage() {
  return (
    <DocsArticle
      href="/docs/api/rate-limits"
      lead="Each API key can make 300 requests a minute. That's plenty for syncing and automations; the headers on every response tell you where you stand."
    >
      <H2 id="the-limit">How the limit works</H2>
      <ul>
        <li>The limit is per key, so separate integrations with separate keys don&apos;t slow each other down.</li>
        <li>
          A minute starts with a key&apos;s first request and lasts 60 seconds. Every request in it counts, including ones that fail. When it ends, the count
          starts again.
        </li>
        <li>
          Requests with no key, or a key that doesn&apos;t exist, aren&apos;t counted against any key: they get a <code>401</code> before the limit is checked.
          Requests with an expired or revoked key do count.
        </li>
      </ul>

      <H2 id="headers">Rate limit headers</H2>
      <p>Every response to a request made with one of your keys includes these, even when the key has expired or been revoked:</p>
      <Table
        head={["Header", "Example", "Meaning"]}
        rows={[
          [<code key="h">X-RateLimit-Limit</code>, "300", "Requests allowed per minute."],
          [<code key="h">X-RateLimit-Remaining</code>, "298", "Requests left in the current minute."],
          [<code key="h">X-RateLimit-Reset</code>, "1795253584", "When the current minute ends, in Unix seconds (UTC)."],
          [<code key="h">Retry-After</code>, "17", "Only on 429 responses: seconds to wait before trying again."],
        ]}
      />

      <H2 id="when-you-hit-it">When you go over</H2>
      <p>
        You get <code>429 Too Many Requests</code> with the code <code>rate_limited</code>. Nothing was done, so it&apos;s always safe to send the request again
        once <code>Retry-After</code> seconds have passed. The <Link href="/docs/api/request-ids#request-log">request log</Link> shows the first request turned
        away in each minute, not every one.
      </p>
      <JsonExample
        title="429 Too Many Requests"
        value={{ error: "Too many requests: each API key can make 300 a minute. Try again in 17 seconds.", code: "rate_limited", requestId: "req_1hB8wXc0sQe2TzK9mUaD" }}
      />
      <p>
        This helper waits for <code>Retry-After</code> on a 429, backs off on 409 and 5xx responses, and reuses one{" "}
        <Link href="/docs/api/idempotency">Idempotency-Key</Link> across retries of a POST so it only happens once. It reads{" "}
        <code>RELAYDESK_API_URL</code>, set to <code>{apiBaseUrl()}</code>, and <code>RELAYDESK_API_KEY</code>:
      </p>
      <CodeBlock lang="js" title="relaydesk.mjs" code={retryHelper} />

      <H2 id="staying-under">Staying well under it</H2>
      <ul>
        <li>
          <strong>Use webhooks instead of polling.</strong> Rather than asking for new messages every few seconds, let RelayDesk tell you:{" "}
          <Link href="/docs/webhooks">Webhooks</Link>.
        </li>
        <li>
          <strong>Ask for bigger pages.</strong> <code>pageSize=100</code> gets four times as much per request as the default.
        </li>
        <li>
          <strong>Cache what rarely changes.</strong> Inboxes, teammates and labels from <code>GET /v1</code> can be fetched once and kept for a while.
        </li>
        <li>
          <strong>Spread out bulk jobs.</strong> For a big import, a steady 4 requests a second stays under the limit.
        </li>
      </ul>
      <Callout type="note">
        Watch <code>X-RateLimit-Remaining</code> in long-running jobs and slow down as it nears zero. That&apos;s gentler than waiting for a 429.
      </Callout>
    </DocsArticle>
  )
}
