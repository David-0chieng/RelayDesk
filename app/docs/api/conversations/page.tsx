import Link from "next/link"

import { JsonExample, RequestExample } from "@/components/docs/code"
import { ApiEndpoint, Callout, ChildParams, DocsArticle, EndpointList, ObjectSection, Param, Params } from "@/components/docs/content"
import { EXAMPLE_IDS, exampleConversation, exampleConversationList } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/conversations")

const emailConversation = {
  ...exampleConversation,
  number: 43,
  inboxId: EXAMPLE_IDS.emailInbox,
  channel: "email",
  subject: "Your order KE-1042",
  priority: "none",
  status: "pending",
  labelIds: [],
  unreadCount: 0,
  lastMessagePreview: "Hi Amina, your order is packed and leaves our roastery tomorrow.",
  waitingSince: null,
  slaDueAt: null,
  contactSourceId: "amina@example.com",
  identityStatus: null,
  firstResponseDueAt: null,
  resolutionDueAt: null,
  slaPolicyId: null,
  meta: {},
}

export default function ConversationsPage() {
  return (
    <DocsArticle
      href="/docs/api/conversations"
      wide
      lead="A conversation is one thread with one customer, on one channel: a website chat, an email thread, a WhatsApp chat. Find them, start them, and change their status, owner, priority and labels."
    >
      <EndpointList
        items={[
          { method: "GET", path: "/v1/conversations", title: "List conversations", href: "#list" },
          { method: "POST", path: "/v1/conversations", title: "Start a conversation", href: "#create" },
          { method: "GET", path: "/v1/conversations/:id", title: "Get a conversation", href: "#retrieve" },
          { method: "PATCH", path: "/v1/conversations/:id", title: "Update a conversation", href: "#update" },
        ]}
      />

      <ObjectSection id="the-conversation-object" title="The conversation object" example={<JsonExample title="The conversation object" value={exampleConversation} />}>
        <p>
          Lists return a summary of each conversation: the fields down to <code>createdAt</code>. Getting, starting or updating one returns the whole object.
        </p>
        <Params title="Attributes">
          <Param name="id" type="string">
            A unique ID.
          </Param>
          <Param name="number" type="integer">
            The number your team sees, like #42. Any conversation endpoint accepts it in place of the ID.
          </Param>
          <Param name="status" type="string">
            <ul>
              <li>
                <code>open</code>: needs your team.
              </li>
              <li>
                <code>pending</code>: waiting on the customer or someone else. Their next message makes it <code>open</code> again.
              </li>
              <li>
                <code>snoozed</code>: out of the way until <code>snoozedUntil</code>, or until the customer writes.
              </li>
              <li>
                <code>resolved</code>: done. A reply in the same email thread reopens it; on chat channels, the customer&apos;s next message starts a new
                conversation.
              </li>
            </ul>
          </Param>
          <Param name="priority" type="string">
            <code>none</code>, <code>low</code>, <code>medium</code>, <code>high</code> or <code>urgent</code>.
          </Param>
          <Param name="subject" type="string">
            The email subject. Empty for chats.
          </Param>
          <Param name="inboxId" type="string">
            The inbox it arrived in.
          </Param>
          <Param name="channel" type="string">
            <code>widget</code> (website chat), <code>email</code>, <code>whatsapp</code>, <code>messenger</code> or <code>instagram</code>.
          </Param>
          <Param name="contact" type="object">
            The customer: <code>id</code>, <code>name</code>, <code>email</code>, <code>phone</code> and <code>avatarUrl</code>. Get the rest from{" "}
            <Link href="/docs/api/contacts#retrieve">the customer</Link>.
          </Param>
          <Param name="assigneeId" type="string | null">
            The teammate it&apos;s assigned to.
          </Param>
          <Param name="teamId" type="string | null">
            The team it&apos;s assigned to.
          </Param>
          <Param name="labelIds" type="string[]">
            Its labels. Names and colours are in <Link href="/docs/api/workspace">GET /v1</Link>.
          </Param>
          <Param name="unreadCount" type="integer">
            Messages from the customer that nobody on your team has opened yet.
          </Param>
          <Param name="muted" type="boolean">
            Muted conversations aren&apos;t reopened by new messages and don&apos;t notify anyone.
          </Param>
          <Param name="lastMessageAt" type="string">
            When the latest message was sent.
          </Param>
          <Param name="lastMessagePreview" type="string">
            The start of the latest message.
          </Param>
          <Param name="waitingSince" type="string | null">
            When the customer started waiting for a reply. <code>null</code> when they aren&apos;t waiting.
          </Param>
          <Param name="snoozedUntil" type="string | null">
            When a snoozed conversation comes back.
          </Param>
          <Param name="slaDueAt" type="string | null">
            The next SLA deadline, if an SLA policy applies.
          </Param>
          <Param name="createdAt" type="string">
            When the conversation started.
          </Param>
        </Params>
        <Params title="Whole object only">
          <Param name="contactSourceId" type="string | null">
            Who the customer is on this channel: their email address, their phone number, or a website visitor&apos;s ID (<code>user:</code> plus your ID once
            they&apos;re <Link href="/docs/chat/identity-verification">verified</Link>).
          </Param>
          <Param name="identityStatus" type="string | null">
            Website chats: <code>verified</code> if your site vouched for the visitor, <code>unverified</code> if it could have but didn&apos;t.
          </Param>
          <Param name="firstReplyAt" type="string | null">
            When your team first replied.
          </Param>
          <Param name="resolvedAt" type="string | null">
            When it was last resolved.
          </Param>
          <Param name="firstResponseDueAt, nextResponseDueAt, resolutionDueAt" type="string | null">
            Deadlines from the SLA policy in <code>slaPolicyId</code>.
          </Param>
          <Param name="slaPolicyId" type="string | null">
            The SLA policy that applies.
          </Param>
          <Param name="meta" type="object">
            What the channel told us. For website chats: <code>pageUrl</code>, <code>pageTitle</code>, <code>referrer</code> and <code>browser</code>.
          </Param>
          <Param name="replyWindow" type="object">
            Whether you can reply right now. WhatsApp, Messenger and Instagram only allow replies for a while after the customer&apos;s last message.
            <ChildParams>
              <Param name="open" type="boolean">
                A normal reply can be sent now.
              </Param>
              <Param name="endsAt" type="string | null">
                When the window closes.
              </Param>
              <Param name="reason" type="string | null">
                Why replies are limited, in plain words.
              </Param>
              <Param name="templatesAllowed" type="boolean">
                WhatsApp: an approved template can still be sent.
              </Param>
            </ChildParams>
          </Param>
          <Param name="csat" type="object | null">
            The customer&apos;s satisfaction rating, once given: <code>rating</code> (1 to 5), <code>comment</code> and <code>createdAt</code>.
          </Param>
        </Params>
      </ObjectSection>

      <ApiEndpoint
        id="list"
        title="List conversations"
        method="GET"
        path="/v1/conversations"
        permission="conversations:read"
        examples={
          <>
            <RequestExample request={{ method: "GET", path: "/conversations", query: { status: "open", sort: "waiting", pageSize: 20 } }} />
            <JsonExample value={exampleConversationList} />
          </>
        }
      >
        <p>
          Conversations that match every filter you give, as a <Link href="/docs/api/pagination">page</Link> of summaries.
        </p>
        <Params title="Query parameters">
          <Param name="status" type="string" defaultValue="all">
            <code>open</code>, <code>pending</code>, <code>snoozed</code>, <code>resolved</code> or <code>all</code>.
          </Param>
          <Param name="view" type="string" defaultValue="all">
            <code>unassigned</code> for conversations nobody owns yet.
          </Param>
          <Param name="inbox" type="string">
            Only this inbox (an inbox ID).
          </Param>
          <Param name="team" type="string">
            Only this team (a team ID).
          </Param>
          <Param name="label" type="string">
            Only conversations with this label (a label ID).
          </Param>
          <Param name="priority" type="string">
            Only this priority.
          </Param>
          <Param name="q" type="string">
            Search the subject, the customer&apos;s name, email and phone, and the text of every message and note. <code>42</code> or <code>#42</code> also
            finds conversation 42.
          </Param>
          <Param name="sort" type="string" defaultValue="newest">
            <code>newest</code> or <code>oldest</code> by latest message, <code>waiting</code> (longest-waiting customer first), or <code>priority</code>.
          </Param>
          <Param name="page" type="integer" defaultValue="1" />
          <Param name="pageSize" type="integer" defaultValue="25">
            1 to 100.
          </Param>
        </Params>
      </ApiEndpoint>

      <ApiEndpoint
        id="create"
        title="Start a conversation"
        method="POST"
        path="/v1/conversations"
        permission="conversations:write"
        examples={
          <>
            <RequestExample
              title="Email"
              request={{
                method: "POST",
                path: "/conversations",
                body: {
                  inboxId: EXAMPLE_IDS.emailInbox,
                  to: "amina@example.com",
                  name: "Amina Hassan",
                  subject: "Your order KE-1042",
                  body: "Hi Amina, your order is packed and leaves our roastery tomorrow.",
                },
              }}
            />
            <RequestExample
              title="Contact form"
              request={{
                method: "POST",
                path: "/conversations",
                body: {
                  direction: "incoming",
                  inboxId: EXAMPLE_IDS.emailInbox,
                  from: { email: "amina@example.com", name: "Amina Hassan" },
                  subject: "Wholesale prices",
                  body: "Hello, do you sell 5 kg bags to cafés?",
                },
              }}
            />
            <JsonExample title="Response · 201 Created" value={emailConversation} />
          </>
        }
      >
        <p>Two kinds of conversation can be started from the API:</p>
        <ul>
          <li>
            <strong>You write first</strong> (the default): an email from an email inbox, or an approved template from a WhatsApp inbox. Chat channels can&apos;t
            be started this way, since the customer has to write first.
          </li>
          <li>
            <strong>The customer wrote to you somewhere else</strong>, like a form on your site: send <code>&quot;direction&quot;: &quot;incoming&quot;</code> and
            it arrives in an email inbox as if they&apos;d emailed you. Your team&apos;s replies go to their email address.
          </li>
        </ul>
        <p>Returns the new conversation. If the customer isn&apos;t in RelayDesk yet, they&apos;re added.</p>
        <Params title="Body: you write first">
          <Param name="inboxId" type="string" required>
            An email or WhatsApp inbox.
          </Param>
          <Param name="to" type="string" required>
            An email address, or for WhatsApp a phone number with its country code, like <code>+254712345678</code>.
          </Param>
          <Param name="name" type="string">
            The customer&apos;s name, if they&apos;re new to you.
          </Param>
          <Param name="subject" type="string">
            Required for email.
          </Param>
          <Param name="body" type="string">
            The message. Required for email.
          </Param>
          <Param name="template" type="object">
            Required for WhatsApp: an approved message template.
            <ChildParams>
              <Param name="name" type="string" required>
                The template&apos;s name in WhatsApp Manager.
              </Param>
              <Param name="language" type="string" required>
                Its language code, like <code>en</code> or <code>en_US</code>.
              </Param>
              <Param name="params" type="string[]">
                Values for the template&apos;s placeholders, in order. Up to 20.
              </Param>
              <Param name="preview" type="string" required>
                The text with the values filled in. Your team sees this in the conversation.
              </Param>
            </ChildParams>
          </Param>
          <Param name="authorId" type="string">
            Send it as this teammate. See <Link href="/docs/api#acting-as-a-teammate">acting as a teammate</Link>.
          </Param>
        </Params>
        <Params title="Body: the customer wrote to you">
          <Param name="direction" type="string" required>
            <code>incoming</code>
          </Param>
          <Param name="inboxId" type="string" required>
            An email inbox.
          </Param>
          <Param name="from" type="object" required>
            The customer: <code>email</code> (required) and <code>name</code>.
          </Param>
          <Param name="subject" type="string">
            Defaults to &ldquo;(no subject)&rdquo;.
          </Param>
          <Param name="body" type="string" required>
            What they wrote.
          </Param>
        </Params>
        <Callout type="tip">
          Send an <Link href="/docs/api/idempotency">Idempotency-Key</Link> with these, so a retry after a timeout can&apos;t email the customer twice.
        </Callout>
      </ApiEndpoint>

      <ApiEndpoint
        id="retrieve"
        title="Get a conversation"
        method="GET"
        path="/v1/conversations/:id"
        permission="conversations:read"
        examples={
          <>
            <RequestExample request={{ method: "GET", path: "/conversations/42" }} />
            <JsonExample value={exampleConversation} />
          </>
        }
      >
        <p>
          The whole conversation object. <code>:id</code> is the conversation&apos;s ID or its number. Its messages are at{" "}
          <Link href="/docs/api/messages#list">/messages</Link>.
        </p>
      </ApiEndpoint>

      <ApiEndpoint
        id="update"
        title="Update a conversation"
        method="PATCH"
        path="/v1/conversations/:id"
        permission="conversations:write"
        examples={
          <>
            <RequestExample title="Assign and label" request={{ method: "PATCH", path: "/conversations/42", body: { assigneeId: EXAMPLE_IDS.wanjiru, labels: ["vip", "billing"] } }} />
            <RequestExample title="Snooze" request={{ method: "PATCH", path: "/conversations/42", body: { status: "snoozed", snoozedUntil: "2026-11-24T09:00:00+03:00" } }} />
            <RequestExample title="Resolve" request={{ method: "PATCH", path: "/conversations/42", body: { status: "resolved" } }} />
          </>
        }
      >
        <p>
          Send only what you want to change. Each change is recorded in the conversation, as done by the key or by <code>authorId</code>, and sends a{" "}
          <Link href="/docs/webhooks/events#conversation_updated">conversation_updated</Link> webhook (or conversation_resolved). Returns the updated
          conversation.
        </p>
        <Params title="Body">
          <Param name="status" type="string">
            <code>open</code>, <code>pending</code>, <code>snoozed</code> or <code>resolved</code>.
          </Param>
          <Param name="snoozedUntil" type="string | null">
            With <code>&quot;status&quot;: &quot;snoozed&quot;</code>: when it comes back, as a future time with a timezone. Leave it out to snooze until the
            customer writes.
          </Param>
          <Param name="priority" type="string">
            <code>none</code>, <code>low</code>, <code>medium</code>, <code>high</code> or <code>urgent</code>.
          </Param>
          <Param name="assigneeId" type="string | null">
            A teammate who can work in this inbox, or <code>null</code> to unassign.
          </Param>
          <Param name="teamId" type="string | null">
            A team, or <code>null</code>.
          </Param>
          <Param name="labels" type="string[]">
            The conversation&apos;s labels, by name or ID. This replaces its labels: send <code>[]</code> to remove them all. Labels must already exist in{" "}
            <strong>Settings → Labels</strong>.
          </Param>
          <Param name="authorId" type="string">
            Make the change as this teammate.
          </Param>
        </Params>
      </ApiEndpoint>
    </DocsArticle>
  )
}
