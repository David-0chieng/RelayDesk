---
title: Concepts
description: The ideas RelayDesk is built on, from inboxes and conversations to customers, assignment and automation, and how they fit together.
keywords: glossary, terms, mental model, statuses, overview, how it works
---

RelayDesk has a small number of moving parts. Customers write to an **inbox**, which turns their message into a **conversation**. Your team replies, assigns, labels and resolves it, and everything you learn about the person is kept on their **customer** profile. The examples below use Mlima Coffee, a coffee roaster in Nairobi with a website chat, a support address, WhatsApp, Instagram and a Facebook Page.

## Workspace

A workspace is one company's RelayDesk: its inboxes, conversations, customers, teammates and settings. Nothing is shared between workspaces.

A workspace has a name and a time zone, and business hours and reports use that time zone. Every new workspace starts with one **Website chat** inbox, so the chat can go on your site straight away.

See [Workspace settings](/docs/workspace/settings).

## Inboxes and channels

An inbox is one place customers reach you, on one channel. There are five channels: website chat, email, WhatsApp, Facebook Messenger and Instagram. You can have several inboxes of the same kind; Mlima Coffee could have a **Support email** inbox and a separate one for wholesale orders.

Each inbox has its own members. Agents see conversations only from inboxes they're members of, while admins see every inbox. An inbox can also send its new conversations to a team, assign them automatically, or be turned off without losing anything.

See [Channels](/docs/channels) for what each channel can do.

## Conversations

A conversation is one thread with one customer in one inbox: a chat on your website, an email thread, a WhatsApp chat. Every conversation has a number, #1, #2 and so on, counted per workspace and never reused. Type `#42` in the search box, open `{{BASE_URL}}/inbox?c=42`, or use `42` in the API, and you get the same conversation.

### Statuses

| Status | What it means | What moves it on |
| --- | --- | --- |
| **Open** | Your team needs to act. New conversations start here. | Someone resolves it, marks it pending or snoozes it. |
| **Pending** | You've answered and you're waiting for the customer. | The customer writes back, and it's open again. |
| **Snoozed** | Out of the way until a time you choose, or until the customer replies. | The time comes or the customer writes, and it's open again. |
| **Resolved** | Done. | Someone reopens it, or the customer replies in the same email thread. |

When the customer writes to a resolved conversation, an email reply in the same thread reopens it. On website chat, WhatsApp, Messenger and Instagram, their next message starts a new conversation instead. A **muted** conversation doesn't reopen and nobody is notified when the customer writes.

### Priority

A conversation can have no priority, or **Low**, **Medium**, **High** or **Urgent**. Priority shows as a colored flag in the list, and sorting by **Priority** puts urgent conversations first.

See [Work with conversations](/docs/inbox/conversations).

## Messages, notes and activity

A conversation's timeline holds four kinds of entries:

- **Messages from the customer**, on whatever channel they used.
- **Replies**, which go to the customer on the same channel. Each shows whether it's sending, sent, delivered, read or not delivered.
- **Private notes**, which only your team sees. Notes are never sent to the customer, and they're the place to @mention a teammate.
- **Activity**, the small grey lines that record what happened: "Baraka Otieno self-assigned this conversation", "Faith Njeri added label refund", "Snooze ended, so this is back in the queue".

In the API, these are messages with a `type` of `incoming`, `outgoing`, `note` or `activity`. See [Reply to customers](/docs/inbox/replies) and the [Messages API](/docs/api/messages).

## Customers

A customer profile holds what you know about one person: name, email, phone, company and location, your own **Customer ID** for them, up to 30 custom fields, notes from your team, and every conversation they've had with you on any channel. In the API, customers are called contacts.

### How customers are matched across channels

Each channel knows a person by its own ID: an email address, a WhatsApp number, a Messenger or Instagram account, a browser on your website. The first time an ID writes to an inbox, RelayDesk decides which customer it belongs to:

1. A signed-in visitor your website vouches for, with [identity verification](/docs/chat/identity-verification), joins the customer with the same Customer ID.
2. An email address, or a WhatsApp number, joins the customer who already has that email or phone number.
3. Anyone else gets a new customer profile.

Website chat visitors aren't matched by the email address they type, since anyone can type anyone's address. Messenger and Instagram don't share an email or phone number at all. When two profiles have the same email or phone, the customer panel in the inbox says so and offers **Merge**, which moves every conversation, note and channel onto one profile.

See [Customers](/docs/customers).

## Teammates, roles and teams

Everyone who signs in is a teammate with one of two roles:

- **Agent**: answers conversations in their inboxes, and manages their own profile, notifications and personal macros.
- **Admin**: everything an agent can do, plus settings, inboxes, people, rules, SLA policies, the help center, and API keys and webhooks.

Teams are groups like Billing, Orders & delivery or Wholesale. A conversation can belong to one team, and teams show in the sidebar so their members can work their own queue. Each teammate also sets their availability to **Online**, **Busy** or **Offline**, which decides whether new conversations are assigned to them.

See [Your team](/docs/workspace/team).

## Assignment

A conversation's assignee is the one teammate responsible for it. You can take a conversation with **Assign to me**, hand it to someone else, or reply to an unassigned conversation, which assigns it to you. Auto-assignment gives each new conversation to the next teammate who is online and in that inbox, in turn, optionally within a team and up to a limit per person.

See [Assignment](/docs/inbox/assignment).

## Labels and folders

Labels are shared tags, like `billing`, `delivery` or `wholesale`, that anyone can put on a conversation. They show in the list and in the sidebar, and you can filter by them. Folders are personal: a folder saves a set of filters, such as "urgent conversations waiting longest", one click away in your sidebar.

See [Labels and folders](/docs/inbox/labels-and-folders).

## Automation

RelayDesk can do routine work for you in several ways:

- **Rules** run by themselves: when something happens (a conversation starts, a message arrives, a conversation changes or is resolved) and the conditions match, they assign, label, reply and more. Rules never trigger other rules, so they can't loop. See [Automation rules](/docs/automation/rules).
- **Macros** are sets of actions a teammate runs in one click, like sending the refund reply, adding the `refund` label and resolving. See [Macros](/docs/inbox/macros).
- **Saved replies** are answers you type `/` to insert. See [Saved replies](/docs/inbox/saved-replies).
- **Business hours** decide when an away message goes out, and a greeting can answer new conversations while you're open. See [Business hours](/docs/automation/business-hours).
- **Auto-resolve** closes conversations that went quiet after your team's last reply. See [Auto-resolve](/docs/automation/auto-resolve).

## SLA policies

An SLA policy sets targets for how fast you answer: **First response within**, **Next response within** and **Resolve within**, counted in business hours only if you like. A conversation with a policy shows a countdown in the list, like **Due in 1d 13h**. When a target is missed, the assignee and every admin are notified, once per conversation. A default policy applies to every new conversation, and rules can apply others.

See [SLA policies](/docs/automation/sla-policies).

## Help center

The help center is a public site of articles at `{{BASE_URL}}/help/<your-workspace>`, with search, categories and "Was this helpful?" votes. Admins write the articles, and anyone on the team can drop a link to one into a reply.

See [Help center](/docs/help-center).
