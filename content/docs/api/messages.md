---
title: Messages
description: Read a conversation's messages, notes and activity, reply to the customer on their channel, or leave an internal note for your team.
keywords: reply, send message, note, private note, internal, activity, attachments, mentions, delivery status, reply window, whatsapp template, send and resolve
---

Messages are everything in a conversation: what the customer wrote, your team's replies, internal notes, and activity lines that record what happened. Read them, reply to the customer, or leave a note for your team. Messages belong to a [conversation](/docs/api/conversations), so these endpoints need the key's **Conversations** permission.

:::endpoints messages

:::

## Four kinds of message {#types}

| `type` | What it is | `senderType` |
| --- | --- | --- |
| `incoming` | What the customer wrote. | `contact` |
| `outgoing` | A reply to the customer, from a teammate, an API key, an automation, or RelayDesk itself (a greeting, say). | `user` or `system` |
| `note` | An internal note for your team. The customer never sees it. | `user` or `system` |
| `activity` | A line about what happened, like "Wanjiru Kamau assigned this to Baraka Otieno". | `system` |

[List messages](/docs/api/messages/list) returns all four, oldest first, the way the conversation reads in RelayDesk. Skip `activity` if you only want what was said.

## Replies and notes

A reply goes to the customer on the conversation's channel: into their chat window, as an email in the same thread, or as a WhatsApp, Messenger or Instagram message. A note, sent with `"private": true`, stays inside RelayDesk.

:::request messages.create

:::

**Who it's from.** Without `authorId`, the message is sent by the key: `senderType` is `system`, `attributes.apiKey` has the key's name, and your team sees **Sent via API** with that name. With `authorId`, it's sent as that teammate, who must be able to work in the conversation's inbox (admins always can). A reply from a teammate also assigns the conversation to them if nobody has it yet.

**What a reply changes.** A reply counts as your team answering, whoever sends it: the customer stops waiting (`waitingSince` becomes `null`), and the conversation's first reply is recorded for reports and SLAs. A note on its own changes nothing about the conversation.

**Changing the status in the same step.** Send `status` with the message (`open`, `pending` or `resolved`) to do what **Send and resolve** does in the inbox. The status changes once the message is added, and sends its own webhook.

**What the API can't send.** Messages from the API are text: there's no way to attach a file.

## Reply windows {#reply-windows}

WhatsApp, Messenger and Instagram only accept replies for 24 hours after the customer's last message. Messenger and Instagram inboxes that use the human agent tag allow 7 days, but only for replies a person writes, so send those as the teammate with `authorId`; a reply from the key itself still gets 24 hours. After that, a reply gets `400 bad_request`, with the reason in `error`:

:::response messages.create 400

:::

Check the conversation's `replyWindow` before you reply: `open` says whether a teammate's reply can go now, and `endsAt` when the window closes. Notes aren't affected; you can add one at any time.

On WhatsApp, an approved message template can still be sent after the window has closed. Send it in `template`, and put the same text in `body`, which is required either way:

```json
{
  "body": "Hi Amina, your order KE-1042 is on its way.",
  "template": {
    "name": "order_update",
    "language": "en",
    "params": ["Amina", "KE-1042"],
    "preview": "Hi Amina, your order KE-1042 is on its way."
  }
}
```

The customer gets the template, with `params` filling its placeholders in order. The message's `body` in RelayDesk is the `preview`, so write it as the customer will read it. A `template` on any other channel gets `400 bad_request`.

## Delivery status {#status}

A reply's `status` follows it out:

- `pending` while it's on its way to the channel. The API answers before it's sent, so a new reply on email, WhatsApp, Messenger or Instagram starts here.
- `sent` once the channel has it. Website chat replies are `sent` straight away, and email replies stay `sent`, since email doesn't report back.
- `delivered` and `read` as WhatsApp, Messenger and Instagram report them.
- `failed` if it couldn't be sent, with the reason in `error`.

Messages from the customer are always `delivered`; notes and activity lines are `sent`.

## Attachments

Files the customer sends are in `attachments`, each with its name, type, size and a `url`. The link is signed, so you can download the file without an API key, and nobody can guess it. Anyone who has it can open the file, though, so treat it like the file itself.

## Mentions in notes {#mentions}

In a note, `@[Name](mention:<teammate ID>)` mentions a teammate, who gets a notification. The note's `body` keeps that markup; webhooks show it as plain `@Name`. Find teammates' IDs with [Get the workspace](/docs/api/workspace/get).

## Reading a whole conversation

List messages starts from the newest messages and works back, in batches of up to 200 (60 unless you ask), with `hasMore` when there are older ones. To go further back, pass the oldest message's ID as `before`. [Pagination](/docs/api/pagination#messages) has a function that loads a whole conversation.

## The message object

:::object Message

:::

## Webhooks

[`message_created`](/docs/webhooks/events/message-created) tells you about each new message from the customer, reply and note, with its text, as it happens. Activity lines and RelayDesk's own greeting, away message and satisfaction survey don't send it. See [Webhooks](/docs/webhooks).
