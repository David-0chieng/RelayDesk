import crypto from "node:crypto"

import Link from "next/link"

import { CodeBlock, CodeTabs } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Step, Steps, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { webhookVerify } from "@/lib/docs/snippets"

export const metadata = docsMetadata("/docs/webhooks/signatures")

// A worked example readers can check their code against; the signature is computed, so it's always right.
const TEST_SECRET = "whsec_test_9Xq2LmT4vB8nR1cZ6yH3"
const TEST_TIMESTAMP = "1795253979"
const TEST_BODY = `{"id":"d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24","event":"ping","workspaceId":"906ca0ae-89f3-4f24-b8e7-a6d443487b9f","createdAt":"2026-11-21T08:19:39.210Z","data":{"message":"This is a test event from RelayDesk settings."}}`
const TEST_SIGNATURE = `sha256=${crypto.createHmac("sha256", TEST_SECRET).update(`${TEST_TIMESTAMP}.${TEST_BODY}`).digest("hex")}`

export default function SignaturesPage() {
  return (
    <DocsArticle
      href="/docs/webhooks/signatures"
      lead="Anyone who finds your webhook URL can send it a request. The signature proves a request came from RelayDesk, wasn't changed on the way, and isn't an old one being replayed."
    >
      <H2 id="how-signing-works">How signing works</H2>
      <p>
        For every attempt, RelayDesk takes the Unix time in <code>X-RelayDesk-Timestamp</code>, a dot, and the request body exactly as sent, and computes an
        HMAC-SHA256 of that with your webhook&apos;s signing secret as the key. The result goes in <code>X-RelayDesk-Signature</code> as <code>sha256=</code>{" "}
        and 64 hex characters.
      </p>
      <CodeBlock lang="text" code={`signed text = timestamp + "." + raw body\nsignature   = "sha256=" + hex(HMAC-SHA256(key: signing secret, message: signed text))`} />

      <H2 id="verifying">Verifying a request</H2>
      <Steps>
        <Step title="Read the raw body">
          <p>
            Before any JSON parsing. Frameworks that parse JSON for you, like Express&apos;s <code>express.json()</code>, hand you an object, and turning it back
            into text rarely gives the same bytes. Get the body as a string or buffer instead.
          </p>
        </Step>
        <Step title="Compute the expected signature">
          <p>
            HMAC-SHA256 of <code>timestamp + &quot;.&quot; + body</code>, keyed with the whole secret including <code>whsec_</code>, as hex, with{" "}
            <code>sha256=</code> in front.
          </p>
        </Step>
        <Step title="Compare it with the signatures we sent">
          <p>
            That&apos;s <code>X-RelayDesk-Signature</code> and, for a while after the secret is rolled, <code>X-RelayDesk-Signature-Previous</code>. Checking
            both means your endpoint keeps working whether it has the new secret or the old one. Compare with a constant-time function, not <code>==</code>, so
            the time a comparison takes reveals nothing. One match is enough.
          </p>
        </Step>
        <Step title="Check the timestamp">
          <p>
            Reject requests more than 5 minutes old (or in the future), so a recorded request can&apos;t be replayed later. Retries are signed again with a new
            timestamp, so they pass.
          </p>
        </Step>
      </Steps>

      <H2 id="examples">Examples</H2>
      <p>
        Complete endpoints. Each reads the secret from <code>RELAYDESK_WEBHOOK_SECRET</code>, answers <code>400</code> to anything that doesn&apos;t check out,
        and <code>2xx</code> otherwise.
      </p>
      <CodeTabs
        tabs={[
          { label: "Node.js", lang: "js", code: webhookVerify.express },
          { label: "Next.js", lang: "ts", code: webhookVerify.nextjs },
          { label: "Python", lang: "python", code: webhookVerify.flask },
          { label: "PHP", lang: "php", code: webhookVerify.php },
          { label: "Ruby", lang: "ruby", code: webhookVerify.rails },
          { label: "Go", lang: "go", code: webhookVerify.go },
        ]}
      />

      <H2 id="test-values">Test your code</H2>
      <p>Your verification code should accept this request. Change one character of the body, and it should refuse it.</p>
      <Table
        head={["", "Value"]}
        rows={[
          ["Secret", <code key="s">{TEST_SECRET}</code>],
          ["X-RelayDesk-Timestamp", <code key="t">{TEST_TIMESTAMP}</code>],
          ["X-RelayDesk-Signature", <code key="g">{TEST_SIGNATURE}</code>],
        ]}
      />
      <CodeBlock lang="json" title="Body (one line, exactly as sent)" code={TEST_BODY} />
      <p>
        The timestamp is in the past, so switch the age check off while you try it, or you&apos;ll (rightly) get a 400.
      </p>

      <H2 id="common-mistakes">Common mistakes</H2>
      <Table
        head={["Symptom", "Likely cause"]}
        rows={[
          ["Every signature fails", "The body was parsed and re-serialised before checking. Use the raw body."],
          ["Every signature fails", "The wrong secret: each webhook has its own, and rolling changes it. Copy it again from the secret dialog."],
          ["Signatures fail after a roll", "The code still has the old secret and only checks X-RelayDesk-Signature. Check X-RelayDesk-Signature-Previous too, or deploy the new secret."],
          ["Valid requests rejected as too old", "Your server's clock is wrong. Sync it with NTP."],
          [
            "Some events processed twice",
            <>
              A retry of a delivery you&apos;d already handled. Skip IDs you&apos;ve seen; see <Link href="/docs/webhooks#duplicates-and-order">duplicates</Link>.
            </>,
          ],
        ]}
      />
      <Callout type="security">
        Never skip verification because the URL is secret. URLs end up in logs, browser histories and screenshots; the signing secret doesn&apos;t.
      </Callout>
    </DocsArticle>
  )
}
