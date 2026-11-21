import Link from "next/link"

import { JsonExample } from "@/components/docs/code"
import { DocsArticle, H2, Param, Params, Table } from "@/components/docs/content"
import { exampleEvents, webhookEnvelope } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/webhooks/events")

const conversationRef = (
  <>
    <Param name="conversationId" type="string">
      The conversation&apos;s ID.
    </Param>
    <Param name="conversationNumber" type="integer">
      Its number, like 42.
    </Param>
  </>
)

const contactFields = (
  <>
    <Param name="contactId" type="string" />
    <Param name="name" type="string" />
    <Param name="email" type="string | null" />
    <Param name="phone" type="string | null" />
    <Param name="company" type="string" />
    <Param name="identifier" type="string | null">
      Your ID for the customer.
    </Param>
  </>
)

export default function EventsPage() {
  return (
    <DocsArticle
      href="/docs/webhooks/events"
      lead="Choose which of these each webhook receives. Every event arrives in the same envelope; this page shows what's in data for each one."
    >
      <Table
        head={["Event", "Sent when"]}
        rows={[
          [<a key="e" href="#conversation_created"><code>conversation_created</code></a>, "A new conversation starts, whoever started it."],
          [<a key="e" href="#message_created"><code>message_created</code></a>, "A customer writes, your team replies, or someone adds a note."],
          [<a key="e" href="#conversation_updated"><code>conversation_updated</code></a>, "A conversation's status, assignee, team, priority, labels, snooze, mute or SLA policy changes."],
          [<a key="e" href="#conversation_resolved"><code>conversation_resolved</code></a>, "A conversation is resolved."],
          [<a key="e" href="#contact_created"><code>contact_created</code></a>, "A new customer is added."],
          [<a key="e" href="#contact_updated"><code>contact_updated</code></a>, "A customer's details change, or two customers are merged."],
          [<a key="e" href="#csat_submitted"><code>csat_submitted</code></a>, "A customer rates a conversation."],
          [<a key="e" href="#ping"><code>ping</code></a>, "You choose Send test. Every webhook gets it, whatever its events."],
        ]}
      />
      <p>
        Payloads are small on purpose: IDs and the facts you&apos;re most likely to need. Fetch anything else from the <Link href="/docs/api">API</Link>. We may
        add fields to <code>data</code> and add new events; ignore what you don&apos;t recognise.
      </p>

      <H2 id="conversation_created">conversation_created</H2>
      <p>
        A customer started a conversation on any channel, or your team (or the API) started one with them. When a customer starts it, a{" "}
        <code>message_created</code> for their first message is sent too.
      </p>
      <Params title="data">
        {conversationRef}
        <Param name="inboxId" type="string">
          The inbox it&apos;s in.
        </Param>
        <Param name="contactId" type="string">
          The customer.
        </Param>
      </Params>
      <JsonExample title="conversation_created" value={webhookEnvelope("conversation_created", exampleEvents.conversation_created)} />

      <H2 id="message_created">message_created</H2>
      <p>
        A new message in a conversation: from the customer (<code>incoming</code>), a reply to them (<code>outgoing</code>), or an internal note (
        <code>note</code>). Activity lines, like &ldquo;Wanjiru assigned this to Baraka&rdquo;, don&apos;t send it.
      </p>
      <Params title="data">
        {conversationRef}
        <Param name="messageId" type="string" />
        <Param name="type" type="string">
          <code>incoming</code>, <code>outgoing</code> or <code>note</code>.
        </Param>
        <Param name="body" type="string">
          The text. Mentions in notes appear as plain <code>@Name</code>.
        </Param>
        <Param name="senderId" type="string | null">
          Replies and notes only: the teammate who sent it, or <code>null</code> when it came from an API key or an automation. Customer messages leave it out;
          the customer is the conversation&apos;s contact.
        </Param>
      </Params>
      <JsonExample title="message_created · from the customer" value={webhookEnvelope("message_created", exampleEvents.message_created)} />
      <JsonExample title="message_created · a reply" value={webhookEnvelope("message_created", exampleEvents.message_created_reply)} />

      <H2 id="conversation_updated">conversation_updated</H2>
      <p>
        Something about a conversation changed, other than it being resolved: by your team, an automation, the API, or the customer, whose message moves a
        pending or snoozed conversation back to open. One event can cover several changes made together.
      </p>
      <Params title="data">
        {conversationRef}
        <Param name="changes" type="string[]">
          What changed: any of <code>status</code>, <code>assigneeId</code>, <code>teamId</code>, <code>priority</code>, <code>labels</code>,{" "}
          <code>snoozedUntil</code>, <code>muted</code> and <code>slaPolicyId</code>. The new values are on the{" "}
          <Link href="/docs/api/conversations#retrieve">conversation</Link>.
        </Param>
      </Params>
      <JsonExample title="conversation_updated" value={webhookEnvelope("conversation_updated", exampleEvents.conversation_updated)} />

      <H2 id="conversation_resolved">conversation_resolved</H2>
      <p>
        A conversation was resolved, by a teammate, an automation or the API. It&apos;s sent instead of <code>conversation_updated</code> for that change. If the
        customer replies in the same email thread, the conversation reopens (unless it&apos;s muted) and you get <code>conversation_updated</code> with{" "}
        <code>status</code> in <code>changes</code>. On chat channels, their next message starts a new conversation instead.
      </p>
      <Params title="data">
        {conversationRef}
        <Param name="changes" type="string[]">
          Always includes <code>status</code>, plus anything else changed at the same moment.
        </Param>
      </Params>
      <JsonExample title="conversation_resolved" value={webhookEnvelope("conversation_resolved", exampleEvents.conversation_resolved)} />

      <H2 id="contact_created">contact_created</H2>
      <p>
        A new customer: someone wrote to you for the first time, or a teammate or the API added them. Customers added by a CSV import don&apos;t send it.
      </p>
      <Params title="data">{contactFields}</Params>
      <JsonExample title="contact_created" value={webhookEnvelope("contact_created", exampleEvents.contact_created)} />

      <H2 id="contact_updated">contact_updated</H2>
      <p>A customer&apos;s details were changed by your team or through the API, or another customer was merged into this one.</p>
      <Params title="data">
        {contactFields}
        <Param name="changed" type="string[]">
          The fields in the update: any of <code>name</code>, <code>email</code>, <code>phone</code>, <code>identifier</code>, <code>company</code>,{" "}
          <code>location</code>, <code>customAttributes</code> and <code>blocked</code>. After a merge, <code>[&quot;merged&quot;]</code>.
        </Param>
        <Param name="mergedContactId" type="string">
          After a merge only: the customer that was merged into this one, which no longer exists. Point anything that used its ID at <code>contactId</code>{" "}
          instead.
        </Param>
      </Params>
      <JsonExample title="contact_updated" value={webhookEnvelope("contact_updated", exampleEvents.contact_updated)} />

      <H2 id="csat_submitted">csat_submitted</H2>
      <p>A customer answered the satisfaction survey after a conversation was resolved, in the chat or from the email we sent them.</p>
      <Params title="data">
        {conversationRef}
        <Param name="rating" type="integer">
          From 1 (very unhappy) to 5 (very happy).
        </Param>
        <Param name="comment" type="string">
          What they wrote, or an empty string.
        </Param>
      </Params>
      <JsonExample title="csat_submitted" value={webhookEnvelope("csat_submitted", exampleEvents.csat_submitted)} />

      <H2 id="ping">ping</H2>
      <p>
        Sent when you choose <strong>Send test</strong>, to check your endpoint. It&apos;s signed like every other event. Answer <code>2xx</code> and do nothing
        else.
      </p>
      <JsonExample title="ping" value={webhookEnvelope("ping", exampleEvents.ping)} />
    </DocsArticle>
  )
}
