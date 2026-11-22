---
title: Messenger
description: Answer messages to your Facebook Page from RelayDesk. Connect the Page through a Meta app, reply for 24 hours after each message, or up to 7 days with the human agent tag.
keywords: facebook messenger, facebook page, meta, page access token, pages_messaging, human agent tag, 24-hour window, webhook, verify token
---

When someone messages your Facebook Page, the conversation lands in your RelayDesk inbox, with their name and profile photo. Your replies go back to them in Messenger, from your Page.

You connect a Page through your own Meta app: create the app, connect it to the Page, add the inbox in RelayDesk, and point the app's webhook at RelayDesk.

## Before you start

- A Facebook account that can manage the Page, with access to [Meta for Developers](https://developers.facebook.com/apps).
- Admin access to RelayDesk.

## Set up the app in Meta

:::steps
### Create a Meta app for Messenger

In [Meta for Developers](https://developers.facebook.com/apps), choose **Create App** and pick the **Engage with customers on Messenger from Meta** use case. The app needs `pages_messaging` and `pages_manage_metadata`, which this use case includes.

### Connect your Page and generate a token

In the use case's **Messenger API Setup**, go to **Generate access tokens** and choose **Connect**. Pick your Page, then **Continue**, **Save** and **Got it**. Generate a Page access token for the Page and copy it.

### Copy the app secret and the Page ID

In **App settings → Basic**, copy the **App secret**. Find the Page ID on the Page itself, under **About → Page transparency**, or in the Page's settings.
:::

## Add the inbox in RelayDesk

:::steps
### Choose Messenger

Go to **Settings → Inboxes → Add an inbox** and choose **Messenger**.

### Paste the details

| Field | What to paste |
| --- | --- |
| **Inbox name** | What your team sees, like "Facebook Messenger". |
| **Facebook Page ID** | The Page's ID. Digits only. |
| **Page access token** | The token you generated for the Page. |
| **App secret** | From **App settings → Basic**. |
| **Reply for up to 7 days (human agent tag)** | Leave off unless Meta has approved your app for the human agent feature. See [Reply windows](#reply-window). |

### Check and connect

Choose **Check and connect**. RelayDesk checks the Page and token with Meta, and subscribes the Page to your app's webhook for these events: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `message_echoes` and `message_reactions`. If Meta refuses, you'll see its reason after "Meta didn't accept these details:". The inbox shows the Page's name in **Settings → Inboxes**.
:::

## Point the webhook at RelayDesk {#webhook}

The inbox's page now shows a **How to set it up** card with a **Callback (webhook) URL** and a **Verify token**.

:::steps
### Configure the webhook

In your app's **Messenger API Setup**, go to **Configure webhooks**. Paste the **Callback URL** and **Verify token** from RelayDesk, and verify and save. RelayDesk only answers Meta's check when the verify token matches.

### Check the Page's subscriptions

Under **Generate access tokens**, the Page should be subscribed to `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `message_echoes` and `message_reactions`. RelayDesk asked for these when you connected; if any are missing, choose **Add Subscriptions** and add them.

### Send a test

Message your Page from a Facebook account that has a role on the app, like your own. It appears in RelayDesk within a few seconds.
:::

> [!IMPORTANT]
> Until Meta grants your app **Advanced Access** to `pages_messaging` through App Review, only people with a role on your app (admins, developers and testers) can reach you through it. Request it before you rely on Messenger for customers.

## Reply windows {#reply-window}

Messenger lets a Page reply for 24 hours after the customer's last message. When that window closes, the reply box turns off with "It's been more than 24 hours since the customer's last message, so Messenger won't deliver a reply until they write again." You can still add private notes, and the window opens again when the customer writes.

If Meta has approved your app for the **Human Agent** feature, turn on **Reply for up to 7 days (human agent tag)** in the inbox's **Connection** card. Replies sent between 24 hours and 7 days after the customer's last message then go out with Meta's `HUMAN_AGENT` tag.

> [!NOTE]
> Meta allows the human agent tag only on messages a person writes, so the 7 days are only for replies a teammate writes, including macros they run. Automatic messages still stop at 24 hours: a rule's **Send a message** is skipped, the [satisfaction survey](/docs/insights/satisfaction) and the [auto-resolve](/docs/automation/auto-resolve) message aren't sent, and the [API](/docs/api/messages/create) refuses a reply unless it's sent as a teammate with `authorId`, saying "It's been more than 24 hours since the customer's last message, and after that Meta only accepts replies written by a person."

## What customers can send {#incoming}

| The customer sends | In RelayDesk |
| --- | --- |
| Text, or a tap on a quick reply | The text. |
| Photos, videos, audio and files | The files. If one can't be downloaded, its link is shown instead. |
| A location | "📍" and a map link. |
| A tap on a button | The button's title. |
| A reaction to one of your messages | "Reacted ❤️", with the emoji they used. |

Deleted messages are ignored. A new customer gets their name and profile photo from Facebook. Messenger doesn't share email addresses or phone numbers, so each Messenger customer starts with a profile of their own; if they've also written by email, [merge](/docs/customers) the two.

Replies someone sends from the Page's own inbox in Meta Business Suite also appear in the conversation, so the history stays complete. They're marked **Sent outside RelayDesk**.

## What your replies look like {#outgoing}

- **Text** goes in messages of up to 1,900 characters; a longer reply is split into several, between paragraphs or words where possible.
- **Files** go as images, videos, audio or files, one per message. Meta downloads each one from your RelayDesk, so it has to be reachable on the public internet.
- **Ticks**: your replies show delivered and read as Messenger reports them.

## What isn't supported

- Starting a conversation. Customers write first; **New conversation** offers only email and WhatsApp.
- Buttons, quick replies, templates and other structured messages.
- Message tags other than `HUMAN_AGENT`.
- Typing indicators and seen markers, in either direction.
- Comments on your Page's posts. Only messages come in.

## Errors

A reply Meta refuses is marked **Not delivered** with the reason and a **Retry** button. The common ones:

| Error | What to do |
| --- | --- |
| It's been more than 24 hours since the customer's last message, so Messenger won't deliver a reply until they write again. | Wait for the customer to write, or use the human agent tag if your app is approved. |
| The access token has expired or was revoked. Reconnect this inbox in Settings → Inboxes. | Generate a new Page access token and save it in the inbox's **Connection** card. |
| The Meta app is missing a permission needed to send this message. | Check the app has `pages_messaging`, and Advanced Access for customers outside your app's roles. |
| This person isn't available to receive messages right now. | Try again later. |

## Troubleshooting

:::accordion Meta can't verify the callback URL
Paste the **Callback (webhook) URL** and **Verify token** exactly as the inbox page shows them. RelayDesk turns the check away when the verify token doesn't match, and Meta needs to reach the URL over HTTPS.
:::

:::accordion Messages from customers don't arrive, but mine do
Your app only has Standard Access, so Meta only sends messages from people with a role on the app. Request Advanced Access to `pages_messaging` in App Review.
:::

:::accordion Nothing arrives at all
Check that **Inbox is on** is turned on, that the **App secret** in RelayDesk belongs to the app the webhook is on (RelayDesk drops anything whose signature doesn't match), and that the Page is subscribed to `messages`. If your server was unreachable for a while, Meta may have turned the webhook off: save the inbox's **Connection** card to subscribe the Page again, and check the webhook in **Messenger API Setup**.
:::

:::accordion Customers show as "Visitor" with no photo
Facebook didn't share the person's name and photo with your app. Edit the customer's name in the details panel; their messages still come through.
:::
