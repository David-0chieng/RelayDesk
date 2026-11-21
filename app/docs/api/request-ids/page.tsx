import Link from "next/link"

import { CodeBlock } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/request-ids")

export default function RequestIdsPage() {
  return (
    <DocsArticle
      href="/docs/api/request-ids"
      lead="Every request gets an ID, and every request made with your keys is in a log you can search. Together they answer “what happened to that call?” in seconds."
    >
      <H2 id="request-ids">Request IDs</H2>
      <p>
        Each response has a <code>Request-Id</code> header, like <code>req_beDEuzSlUnLHoJHg2kbc</code>. Errors repeat it in the body as{" "}
        <code>requestId</code>. It&apos;s unique to that one request.
      </p>
      <CodeBlock
        lang="http"
        code={`HTTP/1.1 404 Not Found
Content-Type: application/json
Request-Id: req_IdDc6Y7RycgjEvY2TUHS
X-RateLimit-Limit: 300
X-RateLimit-Remaining: 297
X-RateLimit-Reset: 1795253584

{"error":"That conversation wasn't found.","code":"not_found","requestId":"req_IdDc6Y7RycgjEvY2TUHS"}`}
      />
      <p>Log it with every failed call. When something goes wrong, it&apos;s the quickest way to find the request in the log, and to get help with it.</p>

      <H2 id="request-log">The request log</H2>
      <p>
        <strong>Settings → API &amp; webhooks → Request log</strong> lists the requests made with your workspace&apos;s keys over the last 14 days, newest first.
        It refreshes itself every 15 seconds.
      </p>
      <Table
        head={["Column", "Shows"]}
        rows={[
          ["Status", "The HTTP status, coloured by outcome."],
          ["Request", "The method and path, with the query string."],
          ["Details", "The error code if it failed, the key that made it, how long it took, and the IP address it came from."],
          ["Request ID", "Click it to copy."],
        ]}
      />
      <p>
        Choose <strong>Errors</strong> to see only failed requests. It&apos;s the first place to look when an integration stops working: a burst of{" "}
        <code>api_key_expired</code> or <code>insufficient_permissions</code> tells you straight away what changed.
      </p>
      <Callout type="note">
        Requests with no key, or a key that doesn&apos;t exist, aren&apos;t in the log, since there&apos;s no way to tell which workspace they were meant for.
        Requests with a revoked or expired key are. When a key goes over its <Link href="/docs/api/rate-limits">rate limit</Link>, the log shows the first
        request turned away each minute rather than every one. Every response has a request ID either way.
      </Callout>

      <H2 id="getting-help">Getting help</H2>
      <p>When you contact us about an API problem, include:</p>
      <ul>
        <li>The request ID, or several if it keeps happening.</li>
        <li>Roughly when it happened, with your timezone.</li>
        <li>What you expected, and what you got instead.</li>
      </ul>
      <p>
        Please never send us an API key. The request ID is all we need, and if a key has been shared by mistake, <Link href="/docs/api/authentication#rolling-keys">roll it</Link>.
      </p>
    </DocsArticle>
  )
}
