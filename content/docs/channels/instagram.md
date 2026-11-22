---
title: Instagram
description: Answer direct messages to your Instagram professional account from RelayDesk, through the Instagram API with Instagram login. Set up the Meta app, the webhook and the token, and know the limits.
keywords: instagram direct, dms, instagram business, creator account, meta, instagram login, access token, human agent tag, webhook, story replies
---

When someone sends your Instagram account a direct message, the conversation lands in your RelayDesk inbox with their name or @username and profile photo. Your replies go back to them in Instagram, from your account.

RelayDesk uses Meta's Instagram API with Instagram login, so the account doesn't need a Facebook Page. It does need to be a professional account: Business or Creator.

## Before you start

- An Instagram professional account. In the Instagram app, switch to a professional account under the account settings if it isn't one.
- Message access for connected tools turned on. In the Instagram app, go to **Settings → Messages and story replies → Message controls** (called **Message requests** in some versions) and, under **Connected tools**, turn on **Allow access to messages**. While it's off, connected apps like RelayDesk can't receive or send the account's messages.
- A Facebook account with access to [Meta for Developers](https://developers.facebook.com/apps), and admin access to RelayDesk.

## Set up the app in Meta

:::steps
### Create a Meta app for Instagram

In [Meta for Developers](https://developers.facebook.com/apps), choose **Create App** and pick the **Manage messaging and content on Instagram** use case. Then customize the use case and open **API setup with Instagram login**. Add the required permissions, `instagram_business_basic` and `instagram_business_manage_messages`.

### Copy the Instagram app secret

The same page shows the **Instagram app ID** and **Instagram app secret**. Copy the **Instagram app secret**. It's not the same as the app secret under **App settings → Basic**, and it's the one RelayDesk needs.

### Add your account and generate a token

Under **Generate access tokens**, choose **Add account**, sign in to Instagram and save. Then choose **Generate token** next to the account and copy the token. RelayDesk turns on the account's **Webhook Subscription** when you connect the inbox.
:::

## Add the inbox in RelayDesk

:::steps
### Choose Instagram

Go to **Settings → Inboxes → Add an inbox** and choose **Instagram**.

### Paste the details

| Field | What to paste |
| --- | --- |
| **Inbox name** | What your team sees, like "Instagram". |
| **Instagram access token** | The token you generated. |
| **App secret** | The **Instagram app secret** from **API setup with Instagram login**, not the app secret under **App settings → Basic**. |
| **Reply for up to 7 days (human agent tag)** | Leave off unless Meta has approved your app for the human agent feature. See [Reply windows](#reply-window). |

### Check and connect

Choose **Check and connect**. RelayDesk asks Instagram which account the token belongs to, saves its ID and @username, and subscribes the account to your app's webhooks (the same as the **Webhook Subscription** switch in the App Dashboard). If Instagram refuses the token, you'll see why after "Instagram didn't accept this token:".
:::

## Point the webhook at RelayDesk {#webhook}

The inbox's page now has a **How to set it up** card with a **Callback (webhook) URL** and a **Verify token**.

:::steps
### Configure webhooks

Back in **API setup with Instagram login**, go to **Configure webhooks**. Paste the **Callback URL** and **Verify token** from RelayDesk and choose **Verify and save**. RelayDesk only answers Meta's check when the verify token matches.

### Subscribe to the fields

Subscribe to these webhook fields:

- `messages`, for messages from customers, and replies you send from the Instagram app
- `messaging_postbacks`, for taps on buttons
- `messaging_seen`, so your replies show as read
- `message_reactions`, for reactions to your messages

### Send a test

Send your account a direct message from an Instagram account that has a role on your Meta app. It appears in RelayDesk within a few seconds.
:::

> [!IMPORTANT]
> Meta only sends your app messages from customers once the app is published and has **Advanced Access** to `instagram_business_manage_messages`, which takes App Review and business verification. Until then, only people with a role on the app can reach you through it.

## Keep the token fresh {#token}

A token generated in the App Dashboard lasts 60 days, and RelayDesk renews it for you in the [background](/docs/self-hosting#background-work): first a day after you save it (Meta only renews tokens that are at least a day old), then every week. Each renewal gives the token another 60 days, so it doesn't run out while the inbox is in use.

Renewing only works while the token still does. If it was revoked, for example by removing the app in the Instagram account's settings, or a token pasted in was already close to its 60 days, replies fail with "The access token has expired or was revoked. Reconnect this inbox in Settings → Inboxes." Generate a new token in **API setup with Instagram login**, paste it into the inbox's **Connection** card, and save.

## Reply windows {#reply-window}

Instagram lets an account reply for 24 hours after the customer's last message. When the window closes, the reply box turns off with "It's been more than 24 hours since the customer's last message, so Instagram won't deliver a reply until they write again." You can still add private notes, and the window opens again when the customer writes.

If Meta has approved your app for the **Human Agent** feature, turn on **Reply for up to 7 days (human agent tag)**. Replies a teammate writes between 24 hours and 7 days after the customer's last message then go out with Meta's `HUMAN_AGENT` tag. Meta allows the tag only on messages a person writes, so automatic messages still stop at 24 hours. See the same note on the [Messenger page](/docs/channels/messenger#reply-window).

## What customers can send {#incoming}

| The customer sends | In RelayDesk |
| --- | --- |
| Text | The text. |
| Photos, videos and audio | The files. If one can't be downloaded, its link is shown instead. |
| A reply to your story | "Replied to your story:" and their text. |
| A tap on a button | The button's title. |
| A reaction to one of your messages | "Reacted ❤️", with the emoji they used. |

A new customer gets their name, or their @username if Instagram has no name, and their profile photo. Instagram doesn't share email addresses or phone numbers, so each Instagram customer starts with a profile of their own; [merge](/docs/customers) it with an existing one when it's the same person.

Replies someone sends from the Instagram app also appear in the conversation, marked **Sent outside RelayDesk**.

## What your replies look like {#outgoing}

- **Text**: Meta accepts up to 1,000 bytes of text in an Instagram message: about 1,000 letters of plain English, fewer with emoji or accented letters. RelayDesk sends a longer reply as several messages, split between paragraphs or words where possible.
- **Files** go one per message, and Meta downloads each one from your RelayDesk, so it must be reachable on the public internet. Instagram accepts images (PNG and JPEG), video, audio and PDF files.
- **Ticks**: your replies show as read once the customer has seen them. Instagram doesn't report delivery.

## What isn't supported

- Starting a conversation. Customers write first.
- Comments and mentions on your posts. Only direct messages come in.
- Group chats.
- Buttons, quick replies, ice breakers and other structured messages.
- Typing indicators and seen markers from RelayDesk.

## Troubleshooting

:::accordion No messages arrive at all
Work through these in order: **Allow access to messages** is on in the Instagram app; **Webhook Subscription** is on for the account under **Generate access tokens**; the webhook is subscribed to `messages`; the **App secret** in RelayDesk is the **Instagram app secret** (RelayDesk drops anything whose signature doesn't match); and **Inbox is on** is turned on.
:::

:::accordion Messages from my own account arrive, but customers' don't
The app hasn't been published with Advanced Access to `instagram_business_manage_messages` yet, so Meta only sends messages from people with a role on the app.
:::

:::accordion Replies suddenly fail with a token error
The token ran out before RelayDesk could renew it, or someone revoked it. Generate a new one and save it in the inbox's **Connection** card. See [Keep the token fresh](#token).
:::
