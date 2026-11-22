---
title: Privacy and data
sidebarTitle: Privacy
description: What RelayDesk stores about your customers and your team, what it deletes by itself and when, how to export data, and exactly what deleting a customer removes.
keywords: gdpr, data protection, personal data, retention, right to erasure, delete data, data export, cookies, local storage
---

This page lists what RelayDesk keeps and how to get it out or delete it, so you can answer your customers' questions and meet your own obligations. It describes the product, not any legal position: what you're required to do depends on where you and your customers are.

## What's stored about customers

| Data | Where it comes from |
| --- | --- |
| Name, email address, phone number, company, location | The channel (an email's sender, a WhatsApp profile name and number, a Messenger or Instagram profile), what visitors type into the website chat, your team, imports and the API. |
| Your customer ID and custom fields | Your team, imports, the API, and [verified](/docs/chat/identity-verification) website visitors. |
| A picture link | Messenger and Instagram profiles. |
| How they reached you | Their email address, WhatsApp number, Messenger or Instagram account ID, or website chat visitor ID, for each inbox. |
| Conversations and messages | Everything they send and your team replies, with attachments. For email, the formatted message too, and its subject, sender, recipients, copies and message IDs. |
| Website chat details | The page they were on (its address and title), the page that sent them there, and their browser and operating system, like *Chrome on Android*. |
| Notes | What your team writes about them, on their profile and as private notes in conversations. |
| Ratings | Their [satisfaction](/docs/insights/satisfaction) ratings and comments. |
| Activity | When they were added, when they last wrote, and the times used for [reports](/docs/insights/metrics). |

Visitors' IP addresses aren't saved with their profile or messages. RelayDesk uses them to limit how many chats and messages one address can send, in short-lived counters that the scheduled cleanup removes once they've expired.

### In the visitor's browser

The website chat doesn't set cookies. It keeps its own state, including the token that lets a visitor see their own chat, in the browser's local storage, under keys that start with `relaydesk:`. Calling [`RelayDesk.shutdown()`](/docs/chat/javascript-api) removes it from your site's storage, for example when someone signs out.

## What's stored about your team

Each teammate's name, email address, job title, phone number and photo; a scrypt hash of their password (never the password); which workspaces they're in and their role; their notification settings and availability; when they were last online; and for each signed-in session, the browser and network address it was started from. Their messages, notes and actions are kept in conversations' activity logs.

## What RelayDesk deletes by itself {#retention}

| Data | Deleted |
| --- | --- |
| Live-update events (what keeps open dashboards and chats current) | After 2 days |
| Notifications in the bell | After 90 days |
| Webhook deliveries, with the data they carried | After 30 days, once they've been delivered or given up on |
| The API request log | After 14 days |
| Saved results of API requests sent with an `Idempotency-Key` | After 24 hours |
| Expired sign-in sessions | Once they expire, 30 days after last use |
| Password reset links | A day after they expire |
| Uploads that were never sent | After a day |

Most of this happens in RelayDesk's background work and its daily scheduled job, so allow a day or so past each time.

Customers, conversations, messages, attachments, notes and ratings are **kept until you delete them**. There's no setting to delete old conversations automatically.

## Exporting data {#export}

| What | How |
| --- | --- |
| Customers | **Export CSV** on the **Customers** page: everyone you can see, with custom fields. See [Export](/docs/customers/import-export#export). |
| Ratings and comments | **Export CSV** on **Reports → Customer satisfaction**. See [Satisfaction](/docs/insights/satisfaction#export). |
| Team performance | **Export CSV** on **Reports**. See [Reports](/docs/insights/reports#export). |
| Conversations and messages | The [API](/docs/api): [List conversations](/docs/api/conversations/list) and [List messages](/docs/api/messages/list), or the [nightly export recipe](/docs/cookbook/nightly-export). |

To gather everything about one customer, open their profile, or use [Get a customer](/docs/api/contacts/get) for their details, notes and recent conversations, then [List messages](/docs/api/messages/list) for each conversation.

## Deleting a customer {#delete-a-customer}

When someone asks you to erase their data, an admin opens their profile in **Customers** and chooses **Delete** at the bottom (*Delete the customer and all their conversations*), or your system calls [Delete a customer](/docs/api/contacts/delete). It can't be undone.

**Removed:**

- Their profile: details, customer ID, custom fields and picture link.
- The ways they reached you, so the same address or account starts a new profile if they write again.
- Every conversation with them, in every inbox, with all its messages, notes, attachments and activity.
- Their satisfaction ratings, and the response and resolution times recorded for those conversations, so they drop out of every report, past periods included.
- Notes about them, notifications about their conversations, and @mentions in them.

**Not removed:**

- Copies outside RelayDesk: emails in your mailbox and theirs, messages in WhatsApp, Messenger and Instagram, and anything your systems received through webhooks or the API.
- Webhook delivery records that included their details, until they're deleted after 30 days.
- Customer and report CSV files someone has already downloaded.

No webhook is sent when a customer is deleted, so if you keep copies in another system, delete them there too.

> [!NOTE]
> If your RelayDesk keeps files in Vercel Blob, deleting a customer removes the records of their attachments, and the links to them stop working, but the files themselves stay in the Blob store. Whoever runs your installation can delete them there. With files kept in Postgres, the default, they're deleted with the customer.

## Deleting other things

| You delete | What goes with it |
| --- | --- |
| An inbox (**Settings → Inboxes**, admins) | Every conversation in it and their messages. Customers' profiles stay. |
| A teammate (**Remove** in **Settings → Team members**) | Their access, personal macros and folders. Their messages and notes stay, and their account remains for other workspaces. See [Remove someone](/docs/workspace/team#remove). |
| A help center article or category | The article; or the category, leaving its articles without one. |
| A label or team | It's taken off every conversation that had it. |

There's no button to delete a whole workspace or your own account. Ask an admin to remove you from a workspace; to remove a workspace entirely, ask whoever runs your RelayDesk.

## Related

:::cards
- icon:shield-lock [Security](/docs/workspace/security): How sign-in, keys, webhooks and files are protected, and what's encrypted.
- icon:users [Customers](/docs/customers): Profiles, merging, blocking and deleting.
- icon:file-import [Import and export](/docs/customers/import-export): Customer data in and out as CSV.
:::
