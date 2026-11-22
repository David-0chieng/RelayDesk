---
title: Event types
description: Every event RelayDesk can send to a webhook, what each delivery looks like, and how to pick out the ones you care about.
keywords: webhook events, payload, envelope, conversation_created, message_created, conversation_updated, conversation_resolved, contact_created, contact_updated, csat_submitted, ping
---

Each webhook receives the events ticked in its settings, and every event arrives in the same envelope. Choose an event for its exact `data` fields, when it's sent and an example delivery.

:::events

:::

## The envelope

Every delivery is a JSON object with the same five fields. Only `data` differs from one event to the next.

:::envelope

:::

The request also carries these headers. [Verify signatures](/docs/webhooks/signatures) explains the last two.

:::envelope headers

:::

## Payloads are small on purpose

Events carry IDs and the facts you're most likely to need, not whole objects. A `conversation_updated` says which fields changed, for example, but not their new values. To act on one, fetch the current state with the IDs it gives you: [Get a conversation](/docs/api/conversations/get) takes `conversationId` or `conversationNumber`, and [Get a customer](/docs/api/contacts/get) takes `contactId`. Fetching also protects you from deliveries that arrive [out of order](/docs/webhooks#duplicates-and-order), since you always get what's true now.

## Picking out the events you want

Filter in two places:

- **In RelayDesk**, tick only the events a webhook needs, so the rest are never sent. A workspace can have several webhooks, each with its own events and URL.
- **In your code**, branch on `event` (also in the `X-RelayDesk-Event` header), then on the fields in `data`. A `message_created` has `type`, so you can skip internal notes; a `conversation_updated` has `changes`, so you can react only when `assigneeId` is in it.

```js title="JavaScript"
// Call this with each delivery once its signature checks out.
async function handleEvent({ event, data }) {
  switch (event) {
    case "message_created":
      if (data.type === "note") return // internal notes stay inside RelayDesk
      return copyToCrm(data.conversationId, data.messageId)
    case "conversation_updated":
      if (data.changes.includes("assigneeId")) return refreshOwner(data.conversationNumber)
      return
    case "ping":
      return // Send test: nothing to do
    default:
      return // an event you don't handle: ignore it rather than failing
  }
}
```

## What doesn't send an event

Some things happen in RelayDesk without a webhook, so don't wait for one:

- **Deleting a customer.** Neither the API nor the dashboard sends anything when a customer, and their conversations, are deleted.
- **Activity lines, automatic messages and echoes.** The activity log in a conversation, the greeting, away message and satisfaction survey RelayDesk sends by itself, and replies your team sends from Meta Business Suite don't send `message_created`.
- **Automatic assignment.** When RelayDesk assigns a conversation by itself, or a teammate takes an unassigned one by replying, `conversation_updated` doesn't report it.
- **Imports.** Customers added or changed by a CSV import don't send `contact_created` or `contact_updated`.
- **Settings.** Changes to inboxes, teammates, teams, labels and other settings have no events. Read them with [Get the workspace](/docs/api/workspace/get) instead.

## How payloads change {#versioning}

Payloads follow the same rules as the [API](/docs/api/versioning). Within `/v1`, `data` can gain fields, but fields are never removed or retyped. Ignore fields you don't recognize, and don't rely on the order of the fields in `data`.

New event types can be added too. They're only sent to a webhook after you tick them in its settings, so a new kind of event can't turn up at an endpoint that isn't expecting it. The one exception is `ping`, which **Send test** delivers whatever a webhook has ticked.
