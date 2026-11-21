import Link from "next/link"

import { JsonExample, RequestExample } from "@/components/docs/code"
import { ApiEndpoint, Callout, ChildParams, DocsArticle, EndpointList, ObjectSection, Param, Params } from "@/components/docs/content"
import { exampleMessage, exampleMessages, exampleNote } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/messages")

export default function MessagesPage() {
  return (
    <DocsArticle
      href="/docs/api/messages"
      wide
      lead="Messages are everything in a conversation: what the customer wrote, your team's replies, internal notes, and the activity in between. Read them, reply, or leave a note for your team."
    >
      <EndpointList
        items={[
          { method: "GET", path: "/v1/conversations/:id/messages", title: "List messages", href: "#list" },
          { method: "POST", path: "/v1/conversations/:id/messages", title: "Reply or add a note", href: "#create" },
        ]}
      />

      <ObjectSection id="the-message-object" title="The message object" example={<JsonExample title="The message object" value={exampleMessage} />}>
        <Params title="Attributes">
          <Param name="id" type="string" />
          <Param name="conversationId" type="string" />
          <Param name="type" type="string">
            <ul>
              <li>
                <code>incoming</code>: from the customer.
              </li>
              <li>
                <code>outgoing</code>: a reply to the customer.
              </li>
              <li>
                <code>note</code>: an internal note. The customer never sees it.
              </li>
              <li>
                <code>activity</code>: a line about what happened, like &ldquo;Wanjiru assigned this to Baraka&rdquo;.
              </li>
            </ul>
          </Param>
          <Param name="senderType" type="string">
            <code>contact</code> (the customer), <code>user</code> (a teammate) or <code>system</code> (RelayDesk itself, an automation, or an API key).
          </Param>
          <Param name="sender" type="object | null">
            Who sent it: <code>id</code>, <code>name</code> and <code>avatarUrl</code>. <code>null</code> for system messages.
          </Param>
          <Param name="body" type="string">
            The text. For emails, the new part of the message, without the quoted thread.
          </Param>
          <Param name="html" type="string | null">
            Emails only: the HTML version, cleaned of anything unsafe.
          </Param>
          <Param name="attributes" type="object">
            Extra details. A message sent with an API key has <code>apiKey</code>, the key&apos;s name.
          </Param>
          <Param name="status" type="string">
            For replies: <code>pending</code> while it&apos;s on its way, then <code>sent</code>, <code>delivered</code> and <code>read</code> as the channel
            reports them, or <code>failed</code>. Not every channel reports every step.
          </Param>
          <Param name="error" type="string | null">
            Why sending failed, in plain words.
          </Param>
          <Param name="attachments" type="array">
            Files, each with <code>id</code>, <code>fileName</code>, <code>contentType</code>, <code>size</code> (bytes) and <code>url</code>. The URL is a signed
            link you can download without a key; keep it private.
          </Param>
          <Param name="createdAt" type="string" />
        </Params>
      </ObjectSection>

      <ApiEndpoint
        id="list"
        title="List messages"
        method="GET"
        path="/v1/conversations/:id/messages"
        permission="conversations:read"
        examples={
          <>
            <RequestExample request={{ method: "GET", path: "/conversations/42/messages", query: { limit: 50 } }} />
            <JsonExample value={exampleMessages} />
          </>
        }
      >
        <p>
          The conversation&apos;s newest messages, oldest first, so you can show them as they appear in a chat. <code>hasMore</code> is true when there are older
          ones: ask again with <code>before</code> set to the first message&apos;s ID. See <Link href="/docs/api/pagination#messages">Pagination</Link>.
        </p>
        <Params title="Query parameters">
          <Param name="limit" type="integer" defaultValue="60">
            1 to 200.
          </Param>
          <Param name="before" type="string">
            A message ID from this conversation: you get the messages before it.
          </Param>
        </Params>
        <Params title="Returns">
          <Param name="items" type="array">
            Messages, oldest first.
          </Param>
          <Param name="hasMore" type="boolean">
            Whether there are older messages.
          </Param>
        </Params>
      </ApiEndpoint>

      <ApiEndpoint
        id="create"
        title="Reply or add a note"
        method="POST"
        path="/v1/conversations/:id/messages"
        permission="conversations:write"
        examples={
          <>
            <RequestExample
              title="Reply and resolve"
              request={{
                method: "POST",
                path: "/conversations/42/messages",
                body: { body: "Yes, Friday works. I've moved your delivery to Friday morning.", status: "resolved" },
              }}
            />
            <RequestExample
              title="Internal note"
              request={{ method: "POST", path: "/conversations/42/messages", body: { body: "Courier confirmed: the parcel left the Thika depot this morning.", private: true } }}
            />
            <JsonExample title="Response · 201 Created" value={exampleNote} />
          </>
        }
      >
        <p>
          A reply goes to the customer on the conversation&apos;s channel: into their chat window, as an email in the same thread, or as a WhatsApp, Messenger or
          Instagram message. A note stays inside RelayDesk for your team. Returns the new message.
        </p>
        <Params title="Body">
          <Param name="body" type="string" required>
            The text, up to 20,000 characters. With a WhatsApp <code>template</code>, the customer gets the template and your team sees its preview.
          </Param>
          <Param name="private" type="boolean" defaultValue="false">
            <code>true</code> for an internal note.
          </Param>
          <Param name="status" type="string">
            Change the conversation&apos;s status in the same step: <code>open</code>, <code>pending</code> or <code>resolved</code>.
          </Param>
          <Param name="authorId" type="string">
            Send it as this teammate, who must be able to work in the conversation&apos;s inbox. Without it, it&apos;s sent by the API key.
          </Param>
          <Param name="template" type="object">
            WhatsApp only: an approved template, for when the 24-hour reply window has closed. Same fields as when{" "}
            <Link href="/docs/api/conversations#create">starting a conversation</Link>.
            <ChildParams>
              <Param name="name" type="string" required />
              <Param name="language" type="string" required />
              <Param name="params" type="string[]" />
              <Param name="preview" type="string" required />
            </ChildParams>
          </Param>
        </Params>
        <Callout type="note" title="When replies aren't allowed">
          WhatsApp, Messenger and Instagram only accept replies for a while after the customer&apos;s last message. Outside that window a reply gets{" "}
          <code>400</code> with the reason; check the conversation&apos;s <code>replyWindow</code> first, and on WhatsApp send a template instead.
        </Callout>
      </ApiEndpoint>
    </DocsArticle>
  )
}
