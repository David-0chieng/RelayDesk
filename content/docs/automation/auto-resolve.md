---
title: Auto-resolve
description: Close conversations that have gone quiet after your team replied, optionally with a closing message, so the queue only shows what still needs you.
keywords: auto close, inactivity, stale conversations, close automatically, cleanup
---

Many conversations end without a goodbye: you answer the question and the customer never writes back. Auto-resolve closes those for you after a set time, so **Open** and **Pending** only hold conversations that still need someone. It's off until an admin turns it on.

## Turn it on

:::steps
### Open the setting

Go to **Settings → General** and find **Auto-resolve**.

### Choose when

Turn on **Resolve open conversations with no activity** and set **After (hours)**: anything from 1 to 2,160 hours (90 days). It starts at 72, three days.

### Write a closing message, or don't

**Closing message** is sent to the customer as the conversation closes, up to 1,000 characters. It starts as *We're closing this conversation since we haven't heard back. Reply any time to reopen it.* Clear it to close quietly.

### Save

Choose **Save changes** at the bottom of the page.
:::

## What gets resolved

A conversation is resolved when all three are true:

| Condition | So these are left alone |
| --- | --- |
| Its status is **Open** or **Pending**. | Snoozed and already resolved conversations. |
| Your team spoke last, so the customer isn't waiting for a reply. | Any conversation where the customer wrote last, however old. |
| Its last message is older than the time you set. Messages from the customer, your team and automatic replies all count; private notes and activity don't. | Conversations with a recent message. |

For example, Baraka tells a customer their order has left the roastery and marks the conversation **Pending**. With auto-resolve set to 72 hours and nothing more from the customer, it closes three days later. A conversation your team started, like an outgoing email that was never answered, closes the same way.

> [!WARNING]
> A snoozed conversation is left alone while it's snoozed, but when the snooze ends it's an ordinary open conversation again. If your team spoke last and the last message is older than your auto-resolve time, it's resolved at the same moment it comes back. When you want a conversation back in the queue, snooze it for less than your auto-resolve time.

## What happens when it resolves

1. **The closing message goes out**, if you wrote one and the channel still accepts messages. It's marked **Sent automatically** in the conversation. WhatsApp, Messenger and Instagram only take automatic messages within 24 hours of the customer's last message (the human agent tag is for messages a person writes), so after a longer wait those conversations close quietly.
2. **The conversation is resolved**, and the activity log says so: *Resolved automatically after 72 hours without a reply*.
3. **Everything that follows a resolve happens**: it counts as resolved in [reports](/docs/insights/reports), credited to whoever it's assigned to; [rules](/docs/automation/rules) on *A conversation is resolved* run; a [`conversation_resolved`](/docs/webhooks/events/conversation-resolved) webhook is sent; and a [satisfaction survey](/docs/insights/satisfaction) goes out if surveys are on and your team replied at least once. The same channel limit applies to the survey, and after an auto-resolve it can take a few minutes to arrive.

## When it runs

Auto-resolve is part of RelayDesk's background work, which runs about once a minute while anyone has RelayDesk or a website chat window open, after API requests and incoming channel messages, and whenever the scheduled job runs. Each run resolves up to 50 conversations per workspace, so a large backlog clears over a few minutes. A conversation can close a little after its exact time.

On a self-hosted install whose scheduled job runs once a day, a quiet night with nobody online and nothing coming in means conversations wait until the next run or until someone opens RelayDesk. See [Background work](/docs/self-hosting#background-work).

## When the customer writes again

What happens depends on the channel:

- **Email.** A reply in the same email thread reopens the conversation (*Reopened because the customer replied*) and puts it back in the queue.
- **Website chat, WhatsApp, Messenger and Instagram.** The next message starts a new conversation, and the old one stays resolved. The new one appears in the customer's history on their [profile](/docs/customers).

A [muted](/docs/automation/rules#actions) email conversation stays resolved when the customer replies in its thread, and so does one with a [blocked](/docs/customers#block-a-customer) customer.

## Troubleshooting

:::accordion A quiet conversation wasn't resolved
Check that the customer didn't write last: auto-resolve never closes a conversation where the customer is waiting for you. Snoozed conversations are skipped too. If both look right, it may be waiting for the next background run, which needs someone to have RelayDesk or a chat window open, an API request or a new message, or the scheduled job to run.
:::

:::accordion The closing message wasn't sent on WhatsApp
WhatsApp only accepts free-form messages within 24 hours of the customer's last message, and auto-resolve usually runs long after that. The conversation still closes, without the message.
:::

:::accordion Conversations came back from snooze already resolved
They were snoozed for longer than your auto-resolve time. See the warning under [What gets resolved](#what-gets-resolved).
:::

## Related

:::cards
- icon:settings [Workspace settings](/docs/workspace/settings): Auto-resolve sits in **Settings → General** with surveys and auto-assignment.
- icon:mood-smile [Satisfaction surveys](/docs/insights/satisfaction): What customers are asked after a conversation is resolved.
- icon:messages [Conversations](/docs/inbox/conversations): Open, pending, snoozed and resolved.
- icon:route [Automation rules](/docs/automation/rules): Act on *A conversation is resolved*.
:::
