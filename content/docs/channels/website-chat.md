---
title: Website chat
description: How chats from your website reach the inbox, what your team sees about each visitor, and what visitors see when you reply, step away or resolve.
keywords: live chat, widget, visitors, chat inbox, pre-chat form, typing, email follow-up
---

Website chat is a chat button on your site. A visitor writes, the conversation appears in your inbox straight away, and your reply shows up in their chat window as you send it. Every workspace starts with a **Website chat** inbox.

This page is about working with chat from the inbox. To put the chat on your site, match it to your brand or control it from JavaScript, see the [Website chat docs](/docs/chat).

:::cards
- icon:download [Install the chat](/docs/chat/install): One line before `</body>`, with guides for WordPress, Shopify, Webflow and more.
- icon:palette [Customize it](/docs/chat/customize): Color, position, welcome message, the pre-chat form and allowed websites.
- icon:id-badge-2 [Identity verification](/docs/chat/identity-verification): Signed-in customers keep their chats on every device.
- icon:calendar-time [Business hours](/docs/automation/business-hours): When the chat says you're away, and the away message and greeting.
:::

## Find your chat

Open **Settings → Inboxes → Website chat**. The card at the top, **Add the chat to your website**, has the snippet to paste into your site and a link, **Open the chat as a customer would**. That link opens your chat on its own page at `{{BASE_URL}}/widget/<your key>`. You can share it anywhere: in an email signature, an Instagram bio or a QR code on a Mlima Coffee bag.

## What visitors see

The chat opens with your heading, tagline and welcome message, and a line that tells visitors whether someone's around:

| The chat says | When |
| --- | --- |
| **We're online** | You're within business hours and at least one member of the inbox is online. |
| **Leave us a message** | You're within business hours, but nobody in the inbox is online. |
| **We're away right now** | You're outside business hours. The chat also says when you're back, like "Back tomorrow at 8:00 AM". |

"Online" means a teammate's availability is **Online** and they have RelayDesk open. If business hours are off, you're treated as always open. Next to the status are photos of up to three of the people who answer, and under it your usual reply time, like "Typically replies in a few minutes".

If the pre-chat form is on, a first-time visitor gives their name and email with their first message (the email can be optional). After that first message they can attach files: up to 5 per message, 4 MB each, as images, PDFs, Word and Excel documents, text and CSV files, audio, and MP4, MOV or WebM videos.

## What your team sees

A chat arrives like any other conversation, under the visitor's name, or their email if they gave no name, or "Visitor". The **Conversation** tab of the details panel adds what the chat knows:

- **Page**: the page they were on when they started, as a link.
- **Browser**: for example "Chrome on Android" or "Safari on iOS".

If you use [identity verification](/docs/chat/identity-verification), a shield next to the visitor's name in the conversation's header shows whether they're **Verified** or **Not verified**; hover it to see which. Verified means your website vouched for who they are, while anyone can type a name and email into the chat.

While the visitor types, you see three moving dots at the end of the conversation.

## Replying

Write in the reply box and press [[Enter]] to send ([[Shift]]+[[Enter]] starts a new line). The reply appears in the visitor's chat with your first name and photo. While you type a reply, the visitor sees that you're typing; a private note never shows.

Your replies get a single tick when sent and turn into blue double ticks (**Read**) once the visitor has the chat open. Everything else in [Reply to customers](/docs/inbox/replies) works here too: saved replies, files, emoji and help center links.

## When the visitor leaves

Visitors often close the tab before anyone answers. If they gave an email address, a reply they haven't seen after 3 minutes is emailed to them, headed "Faith from Mlima Coffee replied", with a **Continue the conversation** button that opens their chat again. Several unseen replies go out as one email. This needs outgoing email set up on your RelayDesk server, and only covers conversations active in the last two days.

If a visitor without an email address writes and your server can send email, the chat asks them for one: **Get replies by email**.

## Resolving a chat

When you resolve a chat, the visitor sees "This conversation has ended. Write to us any time to start a new one." If [satisfaction surveys](/docs/insights/satisfaction) are on and your team replied, a rating card appears in the chat.

Their next message starts a new conversation, with a new number, rather than reopening the old one. In the open chat window, a "New conversation" line marks the break.

## Visitors and customer profiles

Each browser is a separate visitor. Someone who chats from their phone and later from their laptop shows up as two customers, unless your website signs them in with identity verification. Two tabs in the same browser share one chat.

An email address typed into the chat doesn't join the visitor to an existing customer, since anyone can type anyone's address. When a chat visitor has the same email as another customer, the customer panel shows "Another customer, Amina Hassan, has the same email." with **Merge**.

## Limits

| What | Limit |
| --- | --- |
| A visitor's message | 5,000 characters |
| Messages from one visitor | 20 a minute |
| Files from one visitor | 5 per message and 6 uploads a minute, 4 MB each |
| New chats from one network | 60 an hour |

## Troubleshooting

:::accordion The chat says "Chat isn't turned on for this website."
The site isn't in the inbox's **Allowed websites** list. Add it, like `https://www.mlimacoffee.example` or `*.mlimacoffee.example`, in **Settings → Inboxes → Website chat → Appearance and behaviour**, or empty the list to allow any site. See [Security](/docs/chat/security).
:::

:::accordion A visitor sees "Your chat session expired. Reload the page to start again."
Their browser's chat session is no longer valid, for example after you made a new identity key for a signed-in visitor. Reloading the page starts a fresh session.
:::

:::accordion The chat button doesn't appear at all
Check that **Inbox is on** is turned on for the inbox: turning it off hides the chat. Then check the snippet is on the page; [Troubleshooting](/docs/chat/troubleshooting) walks through the rest.
:::

:::accordion A visitor sees "Sign in to chat with us."
**Only signed-in visitors can chat** is on under identity verification, and this visitor isn't signed in on your site. Guests can read the chat but not write.
:::
