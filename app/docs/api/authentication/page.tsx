import Link from "next/link"

import { CodeBlock, JsonExample, RequestExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/authentication")

export default function AuthenticationPage() {
  return (
    <DocsArticle
      href="/docs/api/authentication"
      lead="Every request carries an API key. Keys belong to your workspace, can do only what you allow, and can expire, be rolled without downtime, or be revoked in a click."
    >
      <H2 id="sending-your-key">Sending your key</H2>
      <p>
        Put the key in the <code>Authorization</code> header, after <code>Bearer</code>. Only the header works: keys in the URL would end up in logs and browser
        history, so the API doesn&apos;t accept them there.
      </p>
      <CodeBlock lang="http" code={`GET /api/v1/conversations HTTP/1.1\nAuthorization: Bearer rdk_...`} />
      <p>
        To check a key, call <code>GET /v1</code>. It works with any valid key and tells you which workspace the key belongs to, what it may do and when it
        expires:
      </p>
      <RequestExample request={{ method: "GET", path: "" }} />
      <JsonExample
        title="Part of the response"
        value={{
          workspace: { id: "906ca0ae-89f3-4f24-b8e7-a6d443487b9f", name: "Mlima Coffee", timezone: "Africa/Nairobi" },
          apiKey: { id: "a080a33c-5e5e-48ae-a7cf-f3e1c6391f02", name: "Order sync", permissions: { conversations: "write", contacts: "read" }, expiresAt: "2027-02-19T09:32:03.736Z" },
        }}
      />

      <H2 id="creating-keys">Creating a key</H2>
      <p>
        Admins manage keys in <strong>Settings → API &amp; webhooks</strong>. Choose <strong>New key</strong>, then:
      </p>
      <ol>
        <li>
          <strong>Name it</strong> after what uses it, like &ldquo;Shopify order sync&rdquo;. When you revoke it, you&apos;ll know what stops working.
        </li>
        <li>
          <strong>Choose its permissions</strong>: <em>Full access</em>, <em>Read only</em>, or <em>Custom</em> for each kind of data.
        </li>
        <li>
          <strong>Choose when it expires</strong>: after 7, 30, 60 or 90 days, after a year, or never.
        </li>
      </ol>
      <p>
        The key is shown once, when you create it. RelayDesk keeps only a SHA-256 hash of it, so nobody can see it again, us included. If you lose it, roll it
        or make a new one.
      </p>
      <Callout type="tip">Use one key per integration. Each gets its own permissions, its own lines in the request log, and can be revoked without touching the others.</Callout>

      <H2 id="permissions">Permissions</H2>
      <p>
        Each key has an access level for each kind of data: <strong>None</strong>, <strong>Read</strong>, or <strong>Read &amp; write</strong>. Read covers{" "}
        <code>GET</code> requests; everything else needs write.
      </p>
      <Table
        head={["Data", "Endpoints", "Permission names"]}
        rows={[
          [
            "Conversations",
            <>
              <Link href="/docs/api/conversations">Conversations</Link>, and their <Link href="/docs/api/messages">messages and notes</Link>
            </>,
            <>
              <code>conversations:read</code>, <code>conversations:write</code>
            </>,
          ],
          [
            "Customers",
            <Link key="c" href="/docs/api/contacts">
              Customers
            </Link>,
            <>
              <code>contacts:read</code>, <code>contacts:write</code>
            </>,
          ],
          ["Workspace", <Link key="w" href="/docs/api/workspace">GET /v1</Link>, "Any valid key"],
        ]}
      />
      <p>
        A request the key isn&apos;t allowed to make gets <code>403</code> with the code <code>insufficient_permissions</code>, and an{" "}
        <code>X-RelayDesk-Required-Permission</code> header that names what was missing, such as <code>contacts:write</code>. Change a key&apos;s permissions with{" "}
        <strong>Edit</strong>; it applies from the key&apos;s next request.
      </p>

      <H2 id="expiry">Expiry</H2>
      <p>
        A key that expires limits the damage if it ever leaks. The dashboard shows how long each key has left, and from its expiry time the key gets{" "}
        <code>401</code> with the code <code>api_key_expired</code>. Before then, roll it to get a replacement with the same name, permissions and lifetime.
      </p>

      <H2 id="rolling-keys">Rolling a key</H2>
      <p>
        Rolling swaps a key for a new secret without downtime. Choose <strong>Roll</strong> next to the key and pick how long the old secret keeps working:
      </p>
      <Table
        head={["Option", "Use it when"]}
        rows={[
          ["Stop it now", "The key has leaked. The old secret stops at once."],
          ["1 hour or 24 hours", "You can deploy the new key quickly."],
          ["3 days or 7 days", "The key lives in several places, or deploys take a while."],
        ]}
      />
      <p>
        Both secrets work during that time. Afterwards the old one gets <code>401 api_key_expired</code>, with a message that it was rolled (with{" "}
        <strong>Stop it now</strong>, it&apos;s revoked straight away and gets <code>api_key_revoked</code>). The new key has the
        same name and permissions; if the old key had an expiry, the new one gets the same lifetime, counted from the roll.
      </p>

      <H2 id="revoking-keys">Revoking a key</H2>
      <p>
        <strong>Revoke</strong> stops a key at once and for good: its next request gets <code>401 api_key_revoked</code>. Revoke keys you no longer use. The
        dashboard shows when each key was last used, and from which IP address, which helps you spot the forgotten ones.
      </p>

      <H2 id="key-format">What keys look like</H2>
      <p>
        Keys start with <code>rdk_</code>, then 30 random letters and digits, then a 6-character checksum. The prefix makes a leaked key easy to recognise; the
        checksum lets RelayDesk reject a mistyped key without looking it up.
      </p>
      <CodeBlock lang="text" code={`rdk_ + 30 random characters + 6-character checksum\n\nPattern for today's keys: \\brdk_[0-9A-Za-z]{36}\\b`} />
      <p>
        Use the pattern in your secret-scanning tools, for example as a custom pattern in GitHub secret scanning, to catch keys before they&apos;re pushed. In your
        own code, treat keys as opaque strings: don&apos;t check their length, since the format may grow. Keys made before checksums were added are{" "}
        <code>rdk_</code> plus 40 characters, and still work.
      </p>

      <H2 id="best-practices">Keeping keys safe</H2>
      <ul>
        <li>Keep keys in environment variables or a secrets manager, never in source code. The examples here read RELAYDESK_API_KEY for that reason.</li>
        <li>Never put a key in a web page, a mobile app or anything else that runs on a customer&apos;s device. The website chat doesn&apos;t need one.</li>
        <li>Give each key the least it needs: a reporting script needs read access, not write.</li>
        <li>Give keys an expiry, and roll them on a schedule.</li>
        <li>
          Check the <Link href="/docs/api/request-ids">request log</Link> now and then for requests you don&apos;t recognise.
        </li>
      </ul>
      <Callout type="security" title="If a key leaks">
        Roll it with <strong>Stop it now</strong> (or revoke it), deploy the new key, then look through the request log for anything the old key did that you
        didn&apos;t.
      </Callout>

      <H2 id="errors">Authentication errors</H2>
      <p>
        All of these answer <code>401</code> with a <code>WWW-Authenticate: Bearer</code> header, except the last:
      </p>
      <Table
        head={["Code", "Meaning"]}
        rows={[
          [<code key="c">authentication_required</code>, "There's no Authorization header."],
          [<code key="c">invalid_authorization_header</code>, "The header isn't Bearer followed by a key."],
          [<code key="c">invalid_api_key</code>, "The key doesn't exist, or isn't complete."],
          [<code key="c">api_key_expired</code>, "The key reached its expiry time, or was rolled and its grace period ended."],
          [<code key="c">api_key_revoked</code>, "Someone revoked the key, or rolled it with “Stop it now”."],
          [<code key="c">insufficient_permissions</code>, "403: the key works, but isn't allowed to do this."],
        ]}
      />
    </DocsArticle>
  )
}
