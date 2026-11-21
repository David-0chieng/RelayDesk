import Link from "next/link"

import { CodeBlock, RequestExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/idempotency")

export default function IdempotencyPage() {
  return (
    <DocsArticle
      href="/docs/api/idempotency"
      lead="Networks fail. If a POST times out, you can't tell whether it worked. Send an Idempotency-Key, and retrying it can never send the customer the same reply twice."
    >
      <H2 id="how-it-works">How it works</H2>
      <p>
        Add an <code>Idempotency-Key</code> header to a <code>POST</code>, with a value you make up for that one operation. A UUID is a good choice. RelayDesk
        remembers the first response for that key for 24 hours; if the same request comes again with the same key, you get that saved response back and nothing
        happens a second time.
      </p>
      <RequestExample
        request={{
          method: "POST",
          path: "/conversations/42/messages",
          headers: { "Idempotency-Key": "8f14e45f-ceea-467a-9575-6f0c8a2d1b3e" },
          body: { body: "Your order has shipped. It should arrive on Thursday." },
        }}
      />
      <p>
        A replayed response has the header <code>Idempotent-Replayed: true</code>, and the same status and body as the first one.
      </p>

      <H2 id="what-gets-saved">What gets saved</H2>
      <Table
        head={["The first request…", "Retrying with the same key…"]}
        rows={[
          ["Succeeded (2xx)", "Returns the saved success. Nothing is created again."],
          ["Failed with a 4xx error", "Returns the same error. Fix the request and use a new key."],
          ["Failed with a 5xx error", "Runs the request again. Errors on our side aren't saved, so a retry gets a real second try."],
          [
            "Is still running",
            <>
              Answers <code>409 idempotency_key_in_use</code>. Wait a moment and retry.
            </>,
          ],
        ]}
      />

      <H2 id="rules">Rules</H2>
      <ul>
        <li>Keys are 1 to 255 printable ASCII characters. Anything else gets 400 invalid_idempotency_key.</li>
        <li>Keys belong to the API key that sent them: two of your integrations can&apos;t collide, even with the same value.</li>
        <li>
          A key is tied to its request: the method, the path and query, and the body byte for byte. Reusing a key for a different request gets{" "}
          <code>422 idempotency_key_reused</code>. On a retry, send the exact body you sent the first time.
        </li>
        <li>Saved responses are kept for 24 hours. After that, the key can be used again.</li>
        <li>
          If a first request never finishes (the server restarted mid-way, say), its key is released after 5 minutes, so a retry can go through.
        </li>
        <li>
          Only <code>POST</code> requests use keys. <code>GET</code> and <code>DELETE</code> are safe to repeat as they are, and a <code>PATCH</code> sets the same
          values again.
        </li>
      </ul>

      <H2 id="making-keys">Making keys</H2>
      <p>
        Make a new key for each operation, and keep it with the operation until it has succeeded, so every retry of <em>that</em> operation uses it. A random UUID
        works. Even better is a key derived from the thing you&apos;re doing, which survives a restart of your program:
      </p>
      <CodeBlock
        lang="js"
        code={`// The same order always gets the same key, so the "shipped" reply goes out once, however often this runs.
const idempotencyKey = \`order-\${order.id}-shipped\``}
      />
      <Callout type="tip">
        The retry helper on the <Link href="/docs/api/rate-limits#when-you-hit-it">Rate limits</Link> page does all of this for you.
      </Callout>
    </DocsArticle>
  )
}
