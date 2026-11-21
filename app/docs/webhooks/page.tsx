import Link from "next/link"

import { CodeBlock, JsonExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Param, Params, Step, Steps, Table } from "@/components/docs/content"
import { exampleEvents, webhookEnvelope } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/webhooks")

export default function WebhooksPage() {
  return (
    <DocsArticle
      href="/docs/webhooks"
      lead="Webhooks tell your server what's happening as it happens. When a customer writes, a conversation is resolved or someone rates you, RelayDesk sends your URL a signed JSON request."
    >
      <H2 id="setting-up">Setting up a webhook</H2>
      <Steps>
        <Step title="Build an endpoint">
          <p>
            A URL on your server that accepts <code>POST</code> requests with a JSON body, checks the signature, and answers with any <code>2xx</code> status.{" "}
            <Link href="/docs/webhooks/signatures">Verify signatures</Link> has complete examples.
          </p>
        </Step>
        <Step title="Add it in RelayDesk">
          <p>
            In <strong>Settings → API &amp; webhooks</strong>, choose <strong>New webhook</strong>, enter the URL and tick the events you want. A workspace can
            have several webhooks, each with its own events.
          </p>
        </Step>
        <Step title="Save the signing secret">
          <p>
            Saving shows the webhook&apos;s signing secret, which starts with <code>whsec_</code>. It&apos;s shown once: keep it in your server&apos;s environment.
          </p>
        </Step>
        <Step title="Send a test">
          <p>
            <strong>Send test</strong> delivers a <code>ping</code> event straight away and tells you what your endpoint answered.
          </p>
        </Step>
      </Steps>
      <p>
        The URL must be public and use HTTPS. Addresses on private networks, like <code>10.0.0.5</code> or <code>localhost</code>, are refused, so use a{" "}
        <Link href="#testing-locally">tunnel</Link> while you develop. (A RelayDesk running in development mode also accepts plain <code>http://</code> and local
        addresses.)
      </p>

      <H2 id="the-request">What we send</H2>
      <CodeBlock
        lang="http"
        code={`POST /webhooks/relaydesk HTTP/1.1
Content-Type: application/json
User-Agent: RelayDesk-Webhooks/1.0
X-RelayDesk-Event: message_created
X-RelayDesk-Delivery: d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24
X-RelayDesk-Timestamp: 1795253979
X-RelayDesk-Signature: sha256=3b4c9e…`}
      />
      <Table
        head={["Header", "Contains"]}
        rows={[
          [<code key="h">X-RelayDesk-Event</code>, "The event type, also in the body."],
          [<code key="h">X-RelayDesk-Delivery</code>, "The delivery ID, also the body's id. It stays the same when a delivery is retried."],
          [<code key="h">X-RelayDesk-Timestamp</code>, "When this attempt was sent, in Unix seconds."],
          [
            <code key="h">X-RelayDesk-Signature</code>,
            <>
              The signature: <code>sha256=</code> and 64 hex characters, made with the webhook&apos;s current signing secret. Always exactly one.
            </>,
          ],
          [
            <code key="h">X-RelayDesk-Signature-Previous</code>,
            <>
              Only for a while after you <Link href="#rolling-the-secret">roll the signing secret</Link> and keep the old one: the same signature, made
              with the old secret.
            </>,
          ],
        ]}
      />
      <JsonExample title="Body" value={webhookEnvelope("message_created", exampleEvents.message_created)} />
      <Params>
        <Param name="id" type="string">
          The delivery ID. Use it to spot a delivery you&apos;ve already handled.
        </Param>
        <Param name="event" type="string">
          The <Link href="/docs/webhooks/events">event type</Link>.
        </Param>
        <Param name="workspaceId" type="string">
          The workspace it happened in.
        </Param>
        <Param name="createdAt" type="string">
          When the event happened, which can be well before a retry arrives.
        </Param>
        <Param name="data" type="object">
          What happened. Events carry the IDs and the key facts; for anything else, ask the <Link href="/docs/api">API</Link> with those IDs.
        </Param>
      </Params>

      <H2 id="responding">Responding</H2>
      <ul>
        <li>
          Answer with a <code>2xx</code> status within <strong>10 seconds</strong>. Anything else, including a redirect or no answer in time, counts as a failure.
        </li>
        <li>
          Answer first, then do the work: put the event on a queue, or handle it after you&apos;ve responded. A slow endpoint gets retried and sees the same event
          twice.
        </li>
        <li>The body of your response is ignored. Your status code and any error are shown in the webhook&apos;s deliveries.</li>
      </ul>

      <H2 id="retries">Retries</H2>
      <p>If a delivery fails, RelayDesk tries again, waiting longer each time:</p>
      <Table
        head={["Attempt", "Sent", "Time since the first try"]}
        rows={[
          ["1", "Straight away", "—"],
          ["2", "1 minute later", "1 minute"],
          ["3", "5 minutes later", "6 minutes"],
          ["4", "30 minutes later", "36 minutes"],
          ["5", "2 hours later", "about 2.5 hours"],
          ["6", "6 hours later", "about 8.5 hours"],
          ["7", "12 hours later", "about 20.5 hours"],
          ["8", "24 hours later", "about 44.5 hours"],
        ]}
      />
      <p>
        After the eighth failure the delivery is marked failed, and you can still send it again by hand. Every attempt is signed afresh with a new timestamp;
        the delivery ID stays the same.
      </p>
      <Callout type="note">
        Retries are sent by RelayDesk&apos;s background job, which runs about once a minute. On a self-hosted RelayDesk where that job runs less often, retries can
        arrive later than this schedule.
      </Callout>

      <H2 id="duplicates-and-order">Duplicates and order</H2>
      <p>Build your endpoint to cope with both of these:</p>
      <ul>
        <li>
          <strong>The same delivery can arrive twice</strong>, for example when your server handled it but the response was lost. Keep the IDs you&apos;ve
          processed for a few days and skip repeats.
        </li>
        <li>
          <strong>Events can arrive out of order</strong>, since a retried delivery can land after a newer one. Use <code>createdAt</code> to tell which came
          first, or fetch the current state from the API instead of relying on the event alone.
        </li>
      </ul>

      <H2 id="deliveries">Checking deliveries</H2>
      <p>
        Choose <strong>Deliveries</strong> next to a webhook to see its 30 most recent deliveries (they&apos;re kept for 30 days): the event, whether it was delivered, your endpoint&apos;s
        status code or error, how many attempts it took, and when the next retry is due.
      </p>
      <p>
        <strong>Resend</strong> sends a delivery again now, with the same ID and body. Use it after fixing a bug in your endpoint, for deliveries that failed or
        that your code mishandled.
      </p>

      <H2 id="rolling-the-secret">Rolling the signing secret</H2>
      <p>
        <strong>Roll secret</strong> gives a webhook a new signing secret, used from then on for <code>X-RelayDesk-Signature</code>. If you choose to keep
        accepting the old one for 24 hours, every delivery in that time also has an <code>X-RelayDesk-Signature-Previous</code> header, signed with the old
        secret. An endpoint that checks both headers keeps working whichever secret it has, so you can deploy the new one at your own pace. The examples in{" "}
        <Link href="/docs/webhooks/signatures">Verify signatures</Link> do this.
      </p>
      <p>
        An endpoint that only checks <code>X-RelayDesk-Signature</code> rejects deliveries from the moment you roll until you deploy the new secret.
      </p>

      <H2 id="security">Security</H2>
      <ul>
        <li>Always check the signature, and that the timestamp is recent. Anyone can send a POST to your URL; only RelayDesk can sign it.</li>
        <li>Use HTTPS, so nobody can read the events on the way.</li>
        <li>
          Treat the signing secret like a password. If it leaks, roll it without keeping the old one, deploy the new secret, and make sure your endpoint no
          longer accepts the old one.
        </li>
      </ul>

      <H3 id="testing-locally">Testing on your own computer</H3>
      <p>
        Point a tunnel at your local server (for example <code>ngrok http 3000</code> or <code>cloudflared tunnel --url http://localhost:3000</code>) and use the
        HTTPS address it gives you as the webhook URL. Then use <strong>Send test</strong>, or do the real thing: start a chat on your site.
      </p>
    </DocsArticle>
  )
}
