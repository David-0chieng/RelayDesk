---
title: WhatsApp
description: Answer customers on your WhatsApp Business number through Meta's Cloud API. Connect the number, reply freely for 24 hours after each message, and send approved templates after that.
keywords: whatsapp business, cloud api, meta, templates, 24-hour window, customer service window, phone number id, system user token, webhook, verify token, usernames, business-scoped user id, bsuid
---

Customers message your WhatsApp Business number the way they message anyone, and the chats land in your RelayDesk inbox. RelayDesk connects through Meta's WhatsApp Cloud API, so everyone in the inbox can answer from their own computer.

Setting it up takes three parts: a Meta app with your number, the inbox in RelayDesk, and Meta's webhook pointed back at RelayDesk.

## Before you start

- A Facebook account with access to [Meta for Developers](https://developers.facebook.com/apps), and a business portfolio in Meta Business Suite (Meta can create one for you while you set up the app).
- The phone number you'll use for WhatsApp Business, able to receive a verification code.
- Admin access to RelayDesk.

## Set up WhatsApp in Meta

:::steps
### Create a Meta app with WhatsApp

In [Meta for Developers](https://developers.facebook.com/apps), choose **Create App**. Add the app's name and your email, pick the **Connect with customers through WhatsApp** use case, choose your business portfolio, and create the app.

### Connect your business number

Choose **Start using the API** to open **API Setup**. Connect the app to a WhatsApp Business account (Meta also calls it a messaging account), or create one, then add and verify your business phone number.

Copy two numbers from this page: the **Phone number ID** of your number, and the **WhatsApp Business Account ID** (the messaging account ID). The access token on this page is temporary, so don't use it in RelayDesk.

### Create a token that doesn't expire

In [Business settings](https://business.facebook.com/latest/settings), open **System users** and add a system user. Choose **Assign assets** and give it your app (**Manage app**, under full control) and your WhatsApp account (**Manage WhatsApp Business accounts**, under full control).

Then choose **Generate token** with these permissions:

- `whatsapp_business_messaging`, to send and receive messages
- `whatsapp_business_management`, so RelayDesk can list your message templates

Meta's guide also adds `business_management`; it does no harm. Copy the token and keep it somewhere safe until the next part.

### Copy the app secret

In the app, go to **App settings → Basic** and copy the **App secret**. Meta signs every webhook with it, and RelayDesk uses it to check that messages really come from Meta.
:::

## Add the inbox in RelayDesk

:::steps
### Choose WhatsApp

Go to **Settings → Inboxes → Add an inbox** and choose **WhatsApp**.

### Paste the details

| Field | What to paste |
| --- | --- |
| **Inbox name** | What your team sees, like "WhatsApp". |
| **Phone number ID** | From **API Setup**, under the number. Digits only. |
| **WhatsApp Business Account ID** | Shown next to the phone number ID. Digits only. |
| **Permanent access token** | The system user token. |
| **App secret** | From **App settings → Basic**. |

### Check and connect

Choose **Check and connect**. RelayDesk asks Meta for the number's details before saving. If Meta refuses, you'll see its reason after "Meta didn't accept these details:". Once connected, **Settings → Inboxes** shows the inbox with its phone number.
:::

## Point Meta's webhook at RelayDesk {#webhook}

The inbox's page now has a **How to set it up** card with two values to copy: the **Callback (webhook) URL** and the **Verify token**.

:::steps
### Open the webhook settings

In your Meta app, open **WhatsApp → Configuration**. For an app made with the **Connect with customers through WhatsApp** use case, it's under **Use cases → Customize → Configuration**.

### Paste the URL and verify token

Paste the **Callback URL** and **Verify token** from RelayDesk, then choose **Verify and save**. Meta checks the URL straight away, and RelayDesk only answers if the verify token matches.

### Subscribe to messages

In the list of webhook fields that appears, subscribe to **messages**. It carries incoming messages and the sent, delivered and read updates for your replies.

### Send a test

From your own phone, send a WhatsApp message to the business number. It appears in RelayDesk within a few seconds, from a customer with your name and number.
:::

## The 24-hour window and templates {#templates}

WhatsApp lets a business reply freely for 24 hours after the customer's last message. Meta calls this the customer service window. Each new message from the customer starts the 24 hours again.

Once the window closes, the reply box turns off and explains: "It's been more than 24 hours since the customer's last message, so WhatsApp only allows an approved template now." You can still write private notes. To reach the customer, send a template:

:::steps
### Choose Send a template

Choose **Send a template** in the notice above the reply box.

### Pick the template and fill it in

![The Send a template dialog with the order_update template filled in, and a preview of the message](/docs/whatsapp-template.webp)

Choose one from **Choose an approved template…**. RelayDesk lists your approved templates, fetched from Meta when you open the dialog, by name and language. Fill in a value for each placeholder, like **Value for {{1}}**. The preview below shows the message the customer will get.

### Send it

Choose **Send template**. In the conversation it shows as **Template “order_update”**, with the text the customer received.
:::

You create and get templates approved in Meta's WhatsApp Manager, not in RelayDesk. RelayDesk fills in numbered placeholders in the template's body, like `{{1}}` and `{{2}}`, and sends headers, footers and buttons that don't change as they are. It can't send templates that need a header image, video or document, a value in a button, or named placeholders like `{{first_name}}`.

### Start a conversation on WhatsApp

WhatsApp only lets a business write first with an approved template. Choose **New conversation**, pick your WhatsApp inbox in **From**, and enter the **Phone number** with its country code, like `+254 712 345 678`. Then choose a template and fill it in. The conversation is assigned to you, and when the customer answers, the 24-hour window opens.

With the API, send a `template` to [Start a conversation](/docs/api/conversations/create), or to [Reply or add a note](/docs/api/messages/create) once the window has closed.

## What customers can send {#incoming}

| The customer sends | In RelayDesk |
| --- | --- |
| Text | The text. |
| A photo, video, voice note, audio file, document or sticker | The file, with its caption. |
| A location | "📍" with the place's name and address, and a map link. |
| A contact card | "👤 Shared a contact:" with the name and phone number. |
| A tap on a button or a list option | The option's text. |
| A reaction | "Reacted 👍", or "Removed a reaction". |
| Anything else | "Sent a message type RelayDesk can't show yet. Open WhatsApp on your phone to see it." |

A new customer gets the name from their WhatsApp profile and their number with its country code, like `+254712345678`. If a customer with exactly that phone number already exists, the chat joins their profile.

### Customers with a WhatsApp username {#usernames}

WhatsApp is rolling out usernames, which people can show instead of their phone number. For someone with a username, Meta only shares the number if your business number and theirs have messaged each other in the last 30 days, or they're in your business's contact book. Otherwise each message carries a business-scoped ID instead: a country code and a long number, like `KE.13491208655302741918`, that's the same for that person every time they write to your business.

RelayDesk handles both:

- A customer whose number isn't shared still gets a conversation, named from their WhatsApp profile (or their @username), with no phone number on their profile. Your replies go to their business-scoped ID.
- When a message carries both the number and the ID, RelayDesk remembers that they belong together. If the same customer later writes with only the ID, the message joins their existing profile and conversation, not a new one.
- You can't start a conversation with someone you only know by their ID: **New conversation** takes a phone number.

## What your replies look like {#outgoing}

- **Text** goes in WhatsApp messages of up to 4,096 characters; a longer reply is split into several, between paragraphs or words where possible. Links get a preview.
- **Files** go one per message. JPEG and PNG images go as photos, WebP as a sticker, MP4 and 3GPP as video, audio files as audio, and anything else as a document with its file name. Your text becomes the caption of the first photo, video or document, unless it's longer than WhatsApp's 1,024-character caption limit; then it goes as a message of its own after the files.
- **Ticks**: your replies show sent, delivered and read as WhatsApp reports them.
- **Blue ticks for the customer**: when someone on your team opens a conversation with new messages, the customer sees their last message as read.

## What isn't supported

- Calls and group chats.
- Sending locations, contact cards, buttons or lists, other than in a template.
- Reacting to, editing or deleting messages from RelayDesk.
- Typing indicators, in either direction.
- Templates with a media header, a value in a button, or named placeholders.

## Errors

When WhatsApp refuses a reply, the message is marked **Not delivered** with the reason, and has a **Retry** button. RelayDesk rewrites the errors people meet most in plain words:

| Error | What to do |
| --- | --- |
| More than 24 hours have passed since the customer last wrote, so WhatsApp only accepts a template message. | Send a template. |
| WhatsApp couldn't deliver this message to the customer's number. | Check the number. It might not be on WhatsApp. |
| WhatsApp doesn't support this kind of message. | Send the content another way, like a file type from the list above. |
| The access token has expired or was revoked. Reconnect this inbox in Settings → Inboxes. | Make a new system user token and save it in the inbox's **Connection** card. |
| The Meta app is missing a permission needed to send this message. | Check the token's permissions. |
| This person isn't available to receive messages right now. | Try again later. |

## Troubleshooting

:::accordion Meta says the callback URL couldn't be validated
Paste the **Callback (webhook) URL** and **Verify token** exactly as the inbox page shows them, with nothing extra. RelayDesk turns the check away when the verify token doesn't match. The URL must be your RelayDesk's public address, so Meta can reach it over HTTPS.
:::

:::accordion Messages from customers don't arrive
Check that the webhook is subscribed to the **messages** field, that **Inbox is on** is turned on, and that the **App secret** in RelayDesk belongs to the same app as the webhook: RelayDesk drops anything whose signature doesn't match it. If one Meta app serves several numbers, each number needs its own inbox, and each inbox only takes messages for its own phone number ID.
:::

:::accordion Templates don't show up in the dialog
Only templates with the status **Approved** in WhatsApp Manager are listed. Check that **WhatsApp Business Account ID** is the account the templates belong to, and that the token has `whatsapp_business_management`.
:::

:::accordion Replies fail with a permissions error
The system user needs the WhatsApp account assigned to it, and the token needs `whatsapp_business_messaging`. Generate a new token with both, paste it into the **Connection** card, and save.
:::
