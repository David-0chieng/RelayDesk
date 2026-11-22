---
title: Webhooks
sidebarTitle: Receive webhooks
description: Webhooks tell your server what's happening as it happens. When a customer writes, a conversation is resolved or someone rates you, RelayDesk sends your URL a signed JSON request.
keywords: webhook, callback, events, endpoint, notifications, retries, deliveries, resend, ping, test
---

Use a webhook when your systems should react to something in RelayDesk: post urgent conversations to Slack, update your CRM when a customer changes, or tag an order when its conversation is resolved. You get a `POST` within moments of the event, instead of asking the API every few seconds whether anything changed.

## Setting up a webhook {#setting-up}

:::steps
### Build an endpoint

A URL on your server that accepts `POST` requests with a JSON body, checks the signature, and answers with any `2xx` status. [Verify signatures](/docs/webhooks/signatures) has complete endpoints in six languages.

### Add it in RelayDesk

In **Settings → API & webhooks**, choose **New webhook**. Enter the **URL**, an optional **Description**, and tick the events you want under **Events**. **Send events** is on, so it starts working as soon as you choose **Save webhook**.

### Save the signing secret

Saving shows the webhook's signing secret, which starts with `whsec_`. It's shown once, so put it in your server's environment straight away (the examples read `RELAYDESK_WEBHOOK_SECRET`), then choose **I've saved it**.

### Send a test

**Send test**, next to the webhook, delivers a `ping` event at once and tells you whether your endpoint answered with a `2xx`.
:::

The URL must use HTTPS and point at a public address. Addresses on private networks, like `10.0.0.5`, `192.168.1.20` or `localhost`, are refused, so use a [tunnel](#testing-locally) while you build. (A RelayDesk running in development mode also accepts plain `http://` and local addresses.) Only admins can manage webhooks, and they're turned off in the shared demo workspace.

## Choosing events

Each webhook gets only the events ticked in its settings. The choices, as **Events** labels them:

| Label | Event |
| --- | --- |
| **Conversation created** | [`conversation_created`](/docs/webhooks/events/conversation-created) |
| **Conversation updated** | [`conversation_updated`](/docs/webhooks/events/conversation-updated) |
| **Conversation resolved** | [`conversation_resolved`](/docs/webhooks/events/conversation-resolved) |
| **Message created** | [`message_created`](/docs/webhooks/events/message-created) |
| **Customer created** | [`contact_created`](/docs/webhooks/events/contact-created) |
| **Customer updated** | [`contact_updated`](/docs/webhooks/events/contact-updated) |
| **Rating submitted** | [`csat_submitted`](/docs/webhooks/events/csat-submitted) |

A new webhook starts with **Conversation created** and **Message created** ticked, and needs at least one event. A workspace can have as many webhooks as you like, each with its own URL and events: one for your CRM that only wants customer events, say, and one for Slack that only wants new conversations. [Event types](/docs/webhooks/events) has what each one sends.

## What we send {#the-request}

Each event is a `POST` to your URL, with headers that say what it is and a signature that proves who sent it:

```http
POST /webhooks/relaydesk HTTP/1.1
Content-Type: application/json
User-Agent: RelayDesk-Webhooks/1.0
X-RelayDesk-Event: message_created
X-RelayDesk-Delivery: d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24
X-RelayDesk-Timestamp: 1795249179
X-RelayDesk-Signature: sha256=4a82b3da17afd4cf1c75c951e43b44f1fe8987960abce1034a13df95409de3d4

{"id":"d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24","event":"message_created","workspaceId":"906ca0ae-89f3-4f24-b8e7-a6d443487b9f","createdAt":"2026-11-21T08:19:39.210Z","data":{"body":"Can I change the delivery day to Friday?","type":"incoming","messageId":"71a9a5b2-a573-4c93-a839-330389513736","conversationId":"90b0d12c-82f4-49de-8600-f3f3f9917a99","conversationNumber":42}}
```

### Headers

:::envelope headers

:::

### Body

:::envelope

:::

Events carry IDs and the key facts, not whole objects. For anything else, ask the [API](/docs/api) with those IDs: a `message_created` has the `conversationNumber` to [get the conversation](/docs/api/conversations/get) and the `messageId` to find the message in [List messages](/docs/api/messages/list).

## Responding {#responding}

- Answer with a `2xx` status within **10 seconds**. Anything else counts as a failure: another status, a redirect, a timeout, or a connection that can't be made.
- Answer first, then do the work: put the event on a queue, or handle it after you've responded. A slow endpoint gets the same event again when it's retried.
- The body of your answer is ignored. Your status code, or the error, is shown in the webhook's [deliveries](#deliveries).

## Retries {#retries}

If a delivery fails, RelayDesk tries again, waiting longer each time:

| Attempt | Sent | Time since the first try |
| --- | --- | --- |
| 1 | Straight away | |
| 2 | 1 minute later | 1 minute |
| 3 | 5 minutes later | 6 minutes |
| 4 | 30 minutes later | 36 minutes |
| 5 | 2 hours later | 2 hours 36 minutes |
| 6 | 6 hours later | 8 hours 36 minutes |
| 7 | 12 hours later | 20 hours 36 minutes |
| 8 | 24 hours later | 44 hours 36 minutes |

After the eighth failure the delivery is marked failed. You can still send it again by hand with **Resend**. Every attempt is signed afresh, with a new `X-RelayDesk-Timestamp`; the delivery ID stays the same.

> [!NOTE]
> The first attempt goes out the moment the event happens. Retries are sent by RelayDesk's background job, which runs at most once a minute: while anyone in your workspace has RelayDesk or a chat window open, after your API requests, and when messages arrive from your channels. In a quiet workspace it otherwise waits for the deployment's scheduled job (once a day by default on Vercel). So a retry can arrive later than this table says, never earlier. Self-hosters can make it run every minute; see [Self-hosting](/docs/self-hosting).

## When an endpoint keeps failing {#failing-endpoints}

RelayDesk never turns a webhook off by itself. Each new event gets its own delivery, retried on the schedule above, and the webhook shows the last problem in red (**Last attempt: Responded with 500**) until a delivery gets through.

- **Fixing the URL** applies to deliveries that are still being retried: their next attempt goes to the new address.
- **Turning off Send events** stops new events from being sent. Deliveries already being retried carry on until they succeed or run out of attempts.
- **Deleting the webhook** stops everything, retries included.

Once your endpoint works again, open its **Deliveries**, choose **Not delivered**, and **Resend** what it missed.

## Duplicates and order {#duplicates-and-order}

Build your endpoint to cope with both of these:

- **The same delivery can arrive twice**, for example when your server handled it but its answer was lost, or after a **Resend**. Keep the delivery IDs you've processed for a few days and skip repeats.
- **Events can arrive out of order**, since a retried delivery can land after a newer one. Use `createdAt` to tell which came first, or fetch the current state from the API instead of relying on the event alone.

## Checking deliveries {#deliveries}

Choose **Deliveries** next to a webhook to see its 30 most recent deliveries. Each one shows:

- whether it was **Delivered**, is **Retrying** or **Failed**, with your endpoint's status code;
- the event, when it happened and how many attempts it took;
- the error, if there was one, and when the next try is due;
- the start of its delivery ID. Click it to copy the whole ID, which is the `X-RelayDesk-Delivery` header your endpoint received.

**Not delivered** shows only the deliveries that haven't gone through. The list refreshes itself every 15 seconds, and finished deliveries are kept for 30 days.

**Resend** sends a delivery again now, with the same ID and body and a fresh signature, and tells you what your endpoint answered. It's a single attempt: a resend that fails is marked failed, not retried. Use it after fixing a bug in your endpoint, for deliveries that failed or that your code mishandled.

## Testing {#testing}

**Send test** delivers a `ping` event to the webhook, whatever events it has ticked, and says whether it got through. If it didn't, the message has your endpoint's answer or the error, and the ping is retried like any other delivery. The [`ping`](/docs/webhooks/events/ping) event is signed like the rest, so it tests your signature check too.

### Testing on your own computer {#testing-locally}

Point a tunnel at your local server (for example `ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000`) and use the HTTPS address it gives you as the webhook's URL. Then choose **Send test**, or do the real thing: start a chat on your site and watch the `conversation_created` and `message_created` arrive.

## Rolling the signing secret {#rolling-the-secret}

**Roll secret** gives a webhook a new signing secret, used from then on for `X-RelayDesk-Signature`. **Keep accepting the old secret for 24 hours** is on by default: for that long, every delivery also has an `X-RelayDesk-Signature-Previous` header, signed with the old secret, and the webhook shows how long the old secret still works.

An endpoint that checks both headers keeps working whichever secret it has, so you can deploy the new secret at your own pace. The examples in [Verify signatures](/docs/webhooks/signatures) do this. An endpoint that only checks `X-RelayDesk-Signature` rejects deliveries from the moment you roll until you deploy the new secret.

## Security {#security}

- Always check the signature, and that the timestamp is recent. Anyone can send a `POST` to your URL; only RelayDesk can sign it.
- Use HTTPS, so nobody can read the events on the way.
- Treat the signing secret like a password. If it leaks, roll it with **Keep accepting the old secret for 24 hours** turned off, deploy the new secret, and make sure your endpoint no longer accepts the old one.
