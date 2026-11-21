import Link from "next/link"

import { DocsArticle, H2, H3, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/changelog")

export default function ChangelogPage() {
  return (
    <DocsArticle href="/docs/changelog" lead="Changes to the REST API, webhooks and website chat, newest first. Anything that could break working code is marked, and announced ahead of time.">
      <H2 id="versioning">How we change things</H2>
      <p>
        The API&apos;s version is in its paths: <code>/v1</code>. Within a version we only make changes that working code can take in its stride:
      </p>
      <Table
        head={["We may do this at any time", "Only in a new version, announced here first"]}
        rows={[
          ["Add endpoints, and optional parameters to existing ones", "Remove or rename an endpoint, parameter or field"],
          ["Add fields to responses and webhook payloads", "Change a field's type or meaning"],
          ["Add webhook events, and values to lists like statuses", "Make an optional parameter required"],
          ["Add error codes, and improve error messages", "Change how signatures, keys or pagination work"],
        ]}
      />
      <p>
        So: ignore fields you don&apos;t recognise, handle unknown error codes by their HTTP status, and don&apos;t match on the text of error messages. When a new
        version comes, the old one keeps working for at least 12 months, and this page says how to move across.
      </p>

      <H2 id="2026-11-21">21 November 2026</H2>
      <p>The first public release of the RelayDesk developer platform.</p>

      <H3 id="2026-11-21-api">REST API v1</H3>
      <ul>
        <li>
          <Link href="/docs/api/conversations">Conversations</Link>, <Link href="/docs/api/messages">messages</Link> and{" "}
          <Link href="/docs/api/contacts">customers</Link>: list, search, create, read and update; reply, add notes, assign, label, snooze and resolve.
        </li>
        <li>
          API keys with per-resource permissions, optional expiry, <Link href="/docs/api/authentication#rolling-keys">rolling</Link> with a grace period, and
          checksummed <code>rdk_</code> secrets that secret scanners can recognise.
        </li>
        <li>
          A <code>Request-Id</code> on every response and a 14-day <Link href="/docs/api/request-ids">request log</Link> in the dashboard.
        </li>
        <li>
          <Link href="/docs/api/idempotency">Idempotent POSTs</Link> with the <code>Idempotency-Key</code> header.
        </li>
        <li>
          <Link href="/docs/api/rate-limits">Rate limits</Link> of 300 requests a minute per key, with <code>X-RateLimit-*</code> and <code>Retry-After</code>{" "}
          headers.
        </li>
        <li>
          <Link href="/docs/api/errors">Errors</Link> with stable codes, per-field messages and the request ID.
        </li>
        <li>
          Find a customer by your own ID or their email with <code>identifier</code> and <code>email</code> on <Link href="/docs/api/contacts#list">list
          customers</Link>.
        </li>
      </ul>

      <H3 id="2026-11-21-webhooks">Webhooks</H3>
      <ul>
        <li>
          Seven <Link href="/docs/webhooks/events">events</Link> for conversations, messages, customers and ratings, signed with HMAC-SHA256.
        </li>
        <li>Eight delivery attempts over about two days, with a delivery log and one-click resend.</li>
        <li>
          Signing secrets can be rolled, with the old secret&apos;s signature sent in <code>X-RelayDesk-Signature-Previous</code> for 24 hours.
        </li>
      </ul>

      <H3 id="2026-11-21-chat">Website chat</H3>
      <ul>
        <li>
          A <Link href="/docs/chat/javascript-api">JavaScript API</Link> to open the chat from your own buttons, follow unread replies, and sign visitors in and
          out.
        </li>
        <li>
          <Link href="/docs/chat/identity-verification">Identity verification</Link> for signed-in customers.
        </li>
        <li>
          Works under a strict <Link href="/docs/chat/customize#content-security-policy">Content Security Policy</Link>, without{" "}
          <code>&apos;unsafe-inline&apos;</code> styles.
        </li>
      </ul>
    </DocsArticle>
  )
}
