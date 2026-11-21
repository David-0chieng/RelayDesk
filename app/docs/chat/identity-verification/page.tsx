import Link from "next/link"

import { CodeBlock, CodeTabs } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Step, Steps, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { identityHash, identityPage, identityWordPress, spaSignInOut } from "@/lib/docs/snippets"
import { widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/chat/identity-verification")

export default function IdentityVerificationPage() {
  const script = widgetScriptUrl()
  return (
    <DocsArticle
      href="/docs/chat/identity-verification"
      lead="When a customer is signed in to your website, your server can vouch for them. Their chats then follow them to every device, and nobody can chat as them by typing in their email."
    >
      <H2 id="why">Why turn it on</H2>
      <p>
        Without verification, the chat knows a visitor only by a token in their browser. A name or email they give is just what they told you, so your team
        shouldn&apos;t share account details on the strength of it. With verification:
      </p>
      <ul>
        <li>The customer&apos;s chat history appears wherever they sign in: their phone, their laptop, a new browser.</li>
        <li>
          Their conversations are matched to the RelayDesk customer with the same ID, so the one you created through the{" "}
          <Link href="/docs/api/contacts">API</Link> or a CSV import is the one that chats.
        </li>
        <li>Your team sees a verified mark, and knows the person really is signed in as that customer.</li>
      </ul>

      <H2 id="how-it-works">How it works</H2>
      <p>
        Your server signs the signed-in user&apos;s ID with a secret only you and RelayDesk know, the inbox&apos;s <strong>identity key</strong>. The page hands the
        ID and the signature (the <em>hash</em>) to the chat, and RelayDesk checks the hash with the same key. Someone who changes the ID in their browser can&apos;t
        make a matching hash without the key.
      </p>
      <Steps>
        <Step title="Turn it on and copy the identity key" id="turn-it-on">
          <p>
            Go to <strong>Settings → Inboxes → Website chat</strong>, and in <strong>Identity verification</strong> switch on{" "}
            <strong>Verify signed-in visitors</strong>. Copy the <strong>Identity key</strong> into your server&apos;s environment as{" "}
            <code>RELAYDESK_IDENTITY_KEY</code>.
          </p>
        </Step>
        <Step title="Sign the user's ID on your server" id="sign-the-id">
          <p>The hash is HMAC-SHA256 of the user&apos;s ID, keyed with the identity key, written as 64 hex characters.</p>
          <CodeTabs
            tabs={[
              { label: "Node.js", lang: "js", code: identityHash.node },
              { label: "Python", lang: "python", code: identityHash.python },
              { label: "PHP", lang: "php", code: identityHash.php },
              { label: "Ruby", lang: "ruby", code: identityHash.ruby },
              { label: "Go", lang: "go", code: identityHash.go },
            ]}
          />
        </Step>
        <Step title="Pass it to the chat" id="pass-it-to-the-chat">
          <p>
            Print the user&apos;s details into the page, before the chat script. Here the hash comes from a server-side template (ERB); use whatever your site is
            built with.
          </p>
          <CodeBlock lang="html" code={identityPage(script)} />
        </Step>
      </Steps>

      <H3 id="wordpress">WordPress</H3>
      <p>This loads the chat and vouches for whoever is signed in to WordPress, all from your theme&apos;s functions.php:</p>
      <CodeBlock lang="php" title="functions.php" code={identityWordPress(script)} />

      <H3 id="single-page-apps">Single-page apps</H3>
      <p>
        Have your server return the hash with the signed-in user (from your <code>/me</code> endpoint, say), then tell the chat when people sign in and out:
      </p>
      <CodeBlock lang="js" code={spaSignInOut} />
      <p>
        There&apos;s a React hook for this in the <Link href="/docs/chat/javascript-api#single-page-apps">JavaScript API</Link>.
      </p>

      <H2 id="rules">Rules for the ID</H2>
      <ul>
        <li>
          Use something that never changes and is never reused, like the user&apos;s ID in your database. Not their email: people change emails.
        </li>
        <li>
          Sign exactly the string you pass as <code>id</code>. <code>42</code> and <code>&quot;042&quot;</code> are different IDs with different hashes. Numbers are
          turned into strings, so <code>42</code> and <code>&quot;42&quot;</code> are the same.
        </li>
        <li>IDs can be up to 120 characters.</li>
        <li>
          The same ID shows up as the customer&apos;s <code>identifier</code> in the <Link href="/docs/api/contacts#the-customer-object">API</Link>.
        </li>
      </ul>

      <H2 id="signed-in-only">Only signed-in visitors</H2>
      <p>
        Switch on <strong>Only signed-in visitors can chat</strong> to keep the chat for your customers. Guests still see the chat button, but are asked to sign in
        before they can write. This suits account-only products, like a dashboard or a client portal.
      </p>

      <H2 id="when-it-goes-wrong">When the hash doesn&apos;t match</H2>
      <Table
        head={["Situation", "What happens"]}
        rows={[
          [
            "The hash is wrong or missing",
            "The visitor chats as a guest, and the browser console says the user couldn't be verified. With “Only signed-in visitors” on, they can't chat until the hash is right.",
          ],
          ["You pass an id but verification is off", "The id is ignored (the console says so); name and email still fill in the form."],
          ["Someone signs out (shutdown())", "Their chat is removed from that browser. The next person starts a new conversation."],
          [
            "You make a new identity key",
            "Every verified session made with the old key ends. Signed-in visitors chat as guests until your server signs with the new key. Their conversations are kept.",
          ],
        ]}
      />

      <H2 id="check-your-hash">Check your hash</H2>
      <p>Compute one by hand and compare it with what your page prints. For the user ID 4821:</p>
      <CodeBlock lang="bash" code={`node -e 'console.log(require("crypto").createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY).update("4821").digest("hex"))'`} />

      <Callout type="security" title="Keep the identity key secret">
        Anyone with the key can sign in to the chat as any of your customers. Keep it on your server only, never in JavaScript that reaches the browser. If it
        leaks, use <strong>Make a new key</strong> in the same settings card, then deploy the new key.
      </Callout>
    </DocsArticle>
  )
}
