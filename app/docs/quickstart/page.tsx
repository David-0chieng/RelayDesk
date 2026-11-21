import Link from "next/link"

import { CodeBlock, CodeTabs, RequestExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Step, Steps } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { chatSnippet, webhookVerify } from "@/lib/docs/snippets"
import { apiBaseUrl, widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/quickstart")

export default function QuickstartPage() {
  return (
    <DocsArticle href="/docs/quickstart" lead="Three short steps: chat on your website, your first API call, and your first webhook. Do them in any order; each takes a few minutes.">
      <H2 id="add-chat">1. Put chat on your website</H2>
      <p>
        Every workspace starts with a <strong>Website chat</strong> inbox, and it comes with a snippet that already has your key in it.
      </p>
      <Steps>
        <Step title="Copy your snippet">
          <p>
            In RelayDesk, open <strong>Settings → Inboxes → Website chat</strong>. The card at the top, <em>Add the chat to your website</em>, has a line like this
            one. Copy it from there, since yours has your key instead of <code>YOUR_WIDGET_KEY</code>.
          </p>
          <CodeBlock lang="html" code={chatSnippet(widgetScriptUrl())} />
        </Step>
        <Step title="Paste it before </body> on every page">
          <p>
            Most sites have one place for code that goes on every page: a footer or &ldquo;custom code&rdquo; setting. There are exact steps for{" "}
            <Link href="/docs/chat/install#wordpress">WordPress</Link>, <Link href="/docs/chat/install#shopify">Shopify</Link>,{" "}
            <Link href="/docs/chat/install#webflow">Webflow</Link>, <Link href="/docs/chat/install#wix">Wix</Link> and{" "}
            <Link href="/docs/chat/install">the rest</Link>.
          </p>
        </Step>
        <Step title="Say hello">
          <p>
            Reload your site and a round chat button appears in the corner. Send a message: it shows up in your RelayDesk inbox straight away, and your reply goes
            back to the chat window.
          </p>
        </Step>
      </Steps>

      <H2 id="first-api-call">2. Make your first API call</H2>
      <Steps>
        <Step title="Create an API key">
          <p>
            Go to <strong>Settings → API &amp; webhooks</strong> and choose <strong>New key</strong>. Name it after what will use it, pick what it may do, and copy
            the key when it&apos;s shown: it starts with <code>rdk_</code> and is shown only once.
          </p>
        </Step>
        <Step title="Keep it in an environment variable">
          <p>Every example in these docs reads the key from <code>RELAYDESK_API_KEY</code>, so it never ends up in your code.</p>
          <CodeBlock lang="bash" code={`export RELAYDESK_API_KEY="rdk_..."`} />
        </Step>
        <Step title="List your open conversations">
          <RequestExample request={{ method: "GET", path: "/conversations", query: { status: "open", pageSize: 5 } }} />
          <p>
            You get back a page of conversations: <code>items</code>, plus <code>total</code>, <code>page</code> and <code>pageSize</code>. From here, try{" "}
            <Link href="/docs/api/messages#create">replying to one</Link> or <Link href="/docs/api/conversations#update">assigning it</Link>.
          </p>
        </Step>
      </Steps>
      <Callout type="security" title="Keys belong on servers">
        An API key can read and change your customers&apos; conversations. Never put one in a web page, a mobile app or a public repository. The website chat
        doesn&apos;t need one.
      </Callout>

      <H2 id="first-webhook">3. Receive your first webhook</H2>
      <Steps>
        <Step title="Write a small endpoint">
          <p>It checks the signature, then logs the event. Pick your language:</p>
          <CodeTabs
            tabs={[
              { label: "Node.js", lang: "js", code: webhookVerify.express },
              { label: "Python", lang: "python", code: webhookVerify.flask },
              { label: "PHP", lang: "php", code: webhookVerify.php },
              { label: "Go", lang: "go", code: webhookVerify.go },
            ]}
          />
        </Step>
        <Step title="Make it reachable">
          <p>
            RelayDesk needs a public <code>https://</code> address. While you build, a tunnel such as ngrok or Cloudflare Tunnel gives your laptop one.
          </p>
        </Step>
        <Step title="Add the webhook">
          <p>
            In <strong>Settings → API &amp; webhooks</strong>, choose <strong>New webhook</strong>, paste your URL and pick the events you want. Save, and copy the
            signing secret (<code>whsec_…</code>) into <code>RELAYDESK_WEBHOOK_SECRET</code>.
          </p>
        </Step>
        <Step title="Send a test">
          <p>
            Choose <strong>Send test</strong> next to the webhook. Your endpoint receives a <code>ping</code> event, and <strong>Deliveries</strong> shows what it
            answered.
          </p>
        </Step>
      </Steps>

      <H2 id="next-steps">Where to next</H2>
      <ul>
        <li>
          <Link href="/docs/chat/identity-verification">Identity verification</Link>, so signed-in customers keep their chat history on every device.
        </li>
        <li>
          <Link href="/docs/api/authentication">Authentication</Link>: permissions, expiry and rolling keys without downtime.
        </li>
        <li>
          <Link href="/docs/webhooks/events">Event types</Link>, with an example of every payload.
        </li>
        <li>
          The full API lives at <code>{apiBaseUrl()}</code>; start with the <Link href="/docs/api">introduction</Link>.
        </li>
      </ul>
    </DocsArticle>
  )
}
