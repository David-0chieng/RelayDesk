---
title: Channels
description: Website chat, email, WhatsApp, Facebook Messenger and Instagram all arrive in one inbox. What each channel can do, and how to connect one.
keywords: inboxes, connect, integrations, compare channels, whatsapp, email, messenger, instagram, website chat
---

Every channel you connect becomes an **inbox**, and conversations from all of them land in the same list for your team. A customer's history follows them across channels: their email thread, their WhatsApp chat and their website chats all show on one customer profile.

:::cards cols=3
- icon:message-circle [Website chat](/docs/channels/website-chat): A chat button on your site. Live replies, typing, files and an email follow-up when visitors leave.
- icon:mail [Email](/docs/channels/email): Your support address over IMAP or a forwarding service, with replies that thread properly.
- icon:brand-whatsapp [WhatsApp](/docs/channels/whatsapp): Your business number through Meta's Cloud API, with approved templates after 24 hours.
- icon:brand-messenger [Messenger](/docs/channels/messenger): Messages to your Facebook Page, with replies for 24 hours or 7 days.
- icon:brand-instagram [Instagram](/docs/channels/instagram): Direct messages to your Instagram professional account.
:::

## What each channel can do {#compare}

| | Website chat | Email | WhatsApp | Messenger | Instagram |
| --- | --- | --- | --- | --- | --- |
| **Who starts a conversation** | The visitor | The customer or your team | The customer, or your team with a template | The customer | The customer |
| **What you know about the customer** | What they type in the chat, or who your site says they are | Email address and name | Phone number and WhatsApp name | Name and profile photo | Name or @username, and photo |
| **Files** | Both ways | Both ways | Both ways | Both ways | Both ways |
| **Read receipts on your replies** | Read, while the visitor has the chat open | No | Delivered and read | Delivered and read | Read |
| **Typing indicators** | Both ways | No | No | No | No |
| **Reply window** | None | None | 24 hours after the customer's last message | 24 hours, or 7 days with the human agent tag | 24 hours, or 7 days with the human agent tag |
| **Templates** | No | No | Approved templates, any time | No | No |
| **With the API** | Read, reply, add notes | Read, reply, add notes, start a conversation, add an email that reached you elsewhere | Read, reply, add notes, send a template, start with a template | Read, reply, add notes | Read, reply, add notes |

A few things hold everywhere:

- Your team can attach up to 10 files of up to 4 MB each to a reply, on any channel. Some channels limit the file types they take; each channel's page says which.
- Private notes, activity lines and labels stay inside RelayDesk. Customers only ever see replies.
- A reply that can't be delivered is marked **Not delivered** with the reason, and has a **Retry** button.
- The API sends text. To send a file, reply from the inbox. See [Reply or add a note](/docs/api/messages/create).

### Reply windows {#reply-windows}

WhatsApp, Messenger and Instagram only let a business reply for a while after the customer's last message. RelayDesk tracks the window for each conversation. When it closes, the reply box says why and turns off, and you can still write private notes. On WhatsApp you can send an approved template instead. The window opens again as soon as the customer writes.

## Connect a channel

Admins add inboxes. You need the account details for the channel (a mailbox password, or a Meta app), and RelayDesk checks them with the provider before it saves anything.

:::steps
### Choose the channel

Go to **Settings → Inboxes** and choose **Add an inbox**, then pick the channel. The page lists what to have ready before you start.

### Fill in the details

Give the inbox a name your team will recognize, like "Support email" or "WhatsApp". Only your team sees it. Then fill in the connection fields for the channel.

### Connect

Choose **Check and connect** (or **Create inbox** for website chat). RelayDesk signs in to your mail server or asks Meta to confirm the details, and shows what went wrong if it can't. Passwords and tokens are stored encrypted and never shown again: the fields read "Saved. Leave empty to keep the current one."

### Finish on the provider's side

The inbox's page shows what to paste back into the provider: the chat snippet for your website, the inbound address for an email forwarding service, or the callback URL and verify token for Meta.
:::

## Inbox settings

Open an inbox from **Settings → Inboxes** to change how it works. These settings are the same for every channel:

| Setting | What it does |
| --- | --- |
| **Name** | What your team sees in the sidebar and the inbox filter. |
| **Inbox is on** | Turn it off to stop new messages and hide the website chat. Nothing is deleted. Messages sent to it while it's off are dropped, except email waiting in an IMAP mailbox, which is fetched when you turn it back on. Replies sent from a turned-off email or Meta inbox fail with "The Support email inbox is turned off." |
| **Assign new conversations automatically** | Round-robin between the inbox's members who are online. It also needs auto-assignment on in **Settings → General**. See [Assignment](/docs/inbox/assignment). |
| **Route to team** | New conversations here get this team, and are assigned within it. Shown once you have a team. |
| **Who works in this inbox** | Agents only see conversations from inboxes they're in. Admins see everything. A new inbox starts with everyone in the workspace. |

The **Connection** card (**Appearance and behaviour** for website chat) holds the channel's own settings. For email and the Meta channels, saving it checks the details with the provider again.

## When an inbox has a problem

If RelayDesk can't deliver a reply or fetch new email, it records the reason on the inbox. The inbox shows **Needs attention** in **Settings → Inboxes**, and its page starts with "This inbox ran into a problem" and the provider's error. The warning clears when the next delivery or email check works, or when you save the connection again.

> [!CAUTION]
> **Delete inbox** removes the inbox and every conversation and message in it, and can't be undone. Customers' profiles stay. To stop a channel for a while, turn **Inbox is on** off instead.
