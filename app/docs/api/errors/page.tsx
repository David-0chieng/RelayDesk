import Link from "next/link"

import { CodeBlock, JsonExample } from "@/components/docs/code"
import { Callout, DocsArticle, H2, Param, Params, Table } from "@/components/docs/content"
import { exampleError, exampleValidationError } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/errors")

const code = (value: string) => <code>{value}</code>

export default function ErrorsPage() {
  return (
    <DocsArticle
      href="/docs/api/errors"
      lead="When a request fails, the status code says what kind of problem it is, and the body says exactly what went wrong: a sentence for people and a code for your program."
    >
      <H2 id="the-error-object">The error object</H2>
      <JsonExample title="404 Not Found" value={exampleError} />
      <Params>
        <Param name="error" type="string">
          What went wrong, in plain words, often with how to fix it. Fine to log or show to a developer; don&apos;t match on it, since the wording can improve.
        </Param>
        <Param name="code" type="string">
          A stable, machine-readable reason. Branch on this. New codes can appear, so treat an unknown one by its HTTP status.
        </Param>
        <Param name="fields" type="object">
          Only when the problem is with what you sent: a message for each field that needs attention, keyed by field name.
        </Param>
        <Param name="requestId" type="string">
          The ID of this request, the same as the <code>Request-Id</code> header. Quote it when you ask for help: it lets us find the request in our logs.
        </Param>
      </Params>
      <JsonExample title="400 Bad Request" value={exampleValidationError} />

      <H2 id="status-codes">HTTP status codes</H2>
      <Table
        head={["Status", "Meaning", "Retry?"]}
        rows={[
          [code("200 OK"), "It worked.", "—"],
          [code("201 Created"), "It worked, and made something new.", "—"],
          [code("400 Bad Request"), "Something about the request is wrong: a field, a parameter, or the JSON itself.", "No: fix the request first."],
          [code("401 Unauthorized"), "The API key is missing, wrong, expired or revoked.", "No"],
          [code("403 Forbidden"), "The key works but isn't allowed to do this.", "No"],
          [code("404 Not Found"), "There's nothing with that ID (or number) in your workspace.", "No"],
          [code("409 Conflict"), "A request with the same Idempotency-Key is still running.", "Yes, after a moment."],
          [code("422 Unprocessable Content"), "This Idempotency-Key was used for a different request.", "No: use a new key."],
          [code("429 Too Many Requests"), "The key made too many requests this minute.", "Yes, after Retry-After seconds."],
          [code("500 Internal Server Error"), "Something broke on our side. It's logged, and we look at every one.", "Yes, with backoff."],
          [code("502, 503, 504"), "RelayDesk or the network in between was briefly unavailable.", "Yes, with backoff."],
        ]}
      />

      <H2 id="error-codes">Error codes</H2>
      <Table
        head={["Code", "Status", "What happened"]}
        rows={[
          [code("authentication_required"), "401", "No Authorization header was sent."],
          [code("invalid_authorization_header"), "401", "The Authorization header isn't Bearer followed by a key."],
          [code("invalid_api_key"), "401", "The key doesn't exist, or part of it is missing."],
          [code("api_key_expired"), "401", "The key reached its expiry time, or it was rolled and the old secret's grace period is over."],
          [code("api_key_revoked"), "401", "The key was revoked in Settings → API & webhooks, or rolled with “Stop it now”."],
          [code("insufficient_permissions"), "403", "The key lacks the permission named in the X-RelayDesk-Required-Permission header."],
          [code("validation_failed"), "400", "One or more fields are invalid or missing; see fields. Also used when an email or customer ID is already taken."],
          [code("invalid_json"), "400", "The body isn't valid JSON."],
          [code("bad_request"), "400", "The request can't be done as asked, for example replying after a WhatsApp conversation's 24-hour window closed. The message says why."],
          [code("unknown_author"), "400", "authorId isn't a teammate in this workspace."],
          [code("author_without_access"), "400", "The teammate in authorId can't work in this conversation's inbox."],
          [code("invalid_idempotency_key"), "400", "The Idempotency-Key header is empty, too long, or has characters other than printable ASCII."],
          [code("not_found"), "404", "The conversation, message or customer doesn't exist in your workspace."],
          [code("idempotency_key_in_use"), "409", "The first request with this Idempotency-Key hasn't finished yet."],
          [code("idempotency_key_reused"), "422", "This Idempotency-Key was already used with a different method, path or body."],
          [code("rate_limited"), "429", "Too many requests from this key this minute."],
          [code("internal_error"), "500", "An unexpected error on our side."],
        ]}
      />

      <H2 id="handling-errors">Handling errors</H2>
      <p>A pattern that holds up well:</p>
      <ul>
        <li>
          <strong>400, 401, 403, 404, 422:</strong> don&apos;t retry. Log the <code>code</code>, <code>error</code> and <code>requestId</code>, and fix the cause.
        </li>
        <li>
          <strong>409 and 429:</strong> wait and retry. For 429, the <code>Retry-After</code> header says how many seconds; see{" "}
          <Link href="/docs/api/rate-limits">Rate limits</Link>.
        </li>
        <li>
          <strong>500 and up, and network errors:</strong> retry a few times with growing waits (1s, 2s, 4s…). For POSTs, send an{" "}
          <Link href="/docs/api/idempotency">Idempotency-Key</Link> so a retry can&apos;t create a duplicate.
        </li>
      </ul>
      <CodeBlock
        lang="js"
        code={`const response = await fetch(url, options)
const data = await response.json()
if (!response.ok) {
  // e.g. "validation_failed: Some fields need attention. (request req_XlJFcXxKlMUV4rrSW8Lz)"
  console.error(\`\${data.code}: \${data.error} (request \${data.requestId})\`, data.fields ?? "")
}`}
      />
      <Callout type="note">
        Every failed request also appears in the <Link href="/docs/api/request-ids">request log</Link>, with its code, so you can see what happened without
        adding logging first.
      </Callout>
    </DocsArticle>
  )
}
