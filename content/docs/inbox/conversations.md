---
title: Work with conversations
sidebarTitle: Conversations
description: Find the conversations that need you and move them along. Views, filters, search, sorting, statuses, snoozing, and changing many conversations at once.
keywords: inbox, conversation list, views, filters, search, sort, bulk actions, snooze, pending, resolve, reopen, unread, mute
---

The inbox has three columns: the conversation list on the left, the open conversation in the middle, and the details panel on the right, with a **Customer** tab and a **Conversation** tab. On a smaller screen the details panel opens from the button at the right of the conversation's header.

## Views in the sidebar

The sidebar decides which conversations the list shows. Its numbers count open conversations.

| View | Shows |
| --- | --- |
| **Mine** | Conversations assigned to you. |
| **Unassigned** | Conversations nobody has taken yet. |
| **All conversations** | Everything in the inboxes you can see. |
| **Mentions** | Conversations where a teammate @mentioned you in a private note. |
| **Folders** | Your saved filters. See [Labels and folders](/docs/inbox/labels-and-folders). |
| **Inboxes** | One inbox, like **Support email** or **WhatsApp**. |
| **Teams** | One team's conversations. Agents see the teams they belong to; admins see every team. |
| **Labels** | Conversations with one label. |

Agents only ever see conversations from inboxes they're members of. Admins see every inbox.

## Status tabs

Above the list, the tabs **Open**, **Pending**, **Snoozed**, **Resolved** and **All** split the current view by status, each with a count. The list starts on **Open**; a search starts on **All**.

## Filters

![The Filters menu with Assigned to open: Anyone, Me, Nobody (unassigned) and Mentions me](/docs/inbox-filters.webp)

The filter button next to the list's title narrows the current view further. A dot on the button means a filter is on.

| Filter | Options |
| --- | --- |
| **Unread** | Only conversations with messages nobody has opened yet. |
| **Assigned to** | **Anyone**, **Me**, **Nobody (unassigned)** or **Mentions me**. |
| **Inbox** | One inbox. Shown when you have more than one. |
| **Team** | One team. |
| **Label** | One label. |
| **Priority** | **Urgent**, **High**, **Medium** or **Low**. |

Filters combine: **Unread** with **Priority: Urgent** shows urgent conversations that have unread messages. **Clear filters** turns them all off. **Save as folder…** keeps the combination in your sidebar.

Everything about the list lives in the page's address: the view, tab, filters, sort and search. Bookmark it or send it to a teammate, and the back button works as you'd expect.

## Search

Press [[Ctrl]]+[[K]] (or [[⌘]]+[[K]] on a Mac), or click the search box at the top, type, and press [[Enter]]. RelayDesk looks in:

- the customer's name, email address and phone number;
- the conversation's subject;
- the text of every message and private note.

Type a number, like `#42` or `42`, to also find conversation number 42. Search ignores capitals and matches part of a word, so `deliv` finds "delivery". It looks for the whole text as you typed it: `late delivery` finds "late delivery", but not "the delivery was late".

Searches cover every status, so the **All** tab opens with the results; choose another tab to narrow them. [[Esc]] in the search box clears it. On the **Customers** page, the same box searches customers instead.

## Sorting

The sort menu at the top right of the list has four orders:

| Sort | Order |
| --- | --- |
| **Newest first** | The latest message at the top. This is the default. |
| **Oldest first** | The longest-quiet conversation at the top. |
| **Waiting longest** | Customers who have waited longest for your reply first. Conversations where nobody is waiting on you come last. |
| **Priority** | Urgent, then high, medium and low, then no priority; newest first within each. |

## Reading the list

Each row shows the customer's name, the time of the last message, the subject if there is one, and the start of the last message. Alongside, as they apply:

- a blue dot and a red count for unread messages;
- the assignee's photo, or the status on the **All** tab;
- a flag for the priority;
- the SLA countdown, like **Due in 1d 13h**, turning red when the target is missed;
- when a snooze ends, like "Until 9:00 AM" today, "Until tomorrow 9:00 AM", "Until Mon 9:00 AM" or "Until Nov 28", or "Until they reply" (the details panel shows the full date and time);
- up to two labels, and "+2" for more;
- a crossed-out bell for a muted conversation.

The list loads more as you scroll, and the footer counts them: "Showing 25 of 31 conversations".

## Open a conversation

Click a row to open it. The address changes to `{{BASE_URL}}/inbox?c=42`, which you can share with a teammate; clicking **#42** in the conversation's header copies the link. [[Alt]]+[[J]] and [[Alt]]+[[K]] move to the next and previous conversation in the list.

When anyone opens a conversation, its unread messages count as read for the whole team, and a "New messages" line marks where they start. **Mark as unread**, in the **⋯** menu, puts it back in bold for everyone.

If teammates have the same conversation open, their photos appear in the header. When one of them starts typing a reply, a note above the reply box says so: "Achieng is replying right now, so check before you answer."

## Statuses {#statuses}

| To | Do this |
| --- | --- |
| Resolve | Choose **Resolve** in the header, or press [[Alt]]+[[E]]. A message at the bottom offers **Undo**. |
| Wait for the customer | Open the menu next to **Resolve** and choose **Mark as pending (waiting on customer)**. |
| Snooze | Open the menu next to **Resolve** and pick a time. |
| Reopen | Choose **Reopen** on a resolved conversation, or **Move back to open** on a pending one. |

You can also change the status from **Status** on the details panel's **Conversation** tab, or send a reply and change the status in one go with **Send and resolve** or **Send and mark as pending**. See [Reply to customers](/docs/inbox/replies).

When the customer writes to a pending or snoozed conversation, it opens again. A resolved email conversation reopens when the customer replies in the thread; on the other channels, their next message starts a new conversation. Each change adds a line to the conversation's activity, like "Wanjiru Kamau marked this as pending (waiting on the customer)".

### Snoozing {#snooze}

Snoozing takes a conversation out of the **Open** list until it needs you again. The menu offers:

- **Until the customer replies**
- **An hour from now**
- **Tomorrow at 9:00**
- **Next week (Monday 9:00)**

The times are in your computer's time zone. When the time comes, the conversation is open again with the note "Snooze ended, so this is back in the queue", and if nobody is assigned, auto-assignment picks someone. If the customer writes first, it opens straight away: "Snooze ended early because the customer replied". Snoozed conversations wake up in the background, so allow a minute or so.

Rules and macros can snooze for a number of hours, from 1 to 720, or until the customer replies. See [Automation rules](/docs/automation/rules).

### Muting {#mute}

Mute a conversation from the **⋯** menu, or with **Mute this conversation** under the reply box, when you don't want to hear about it: new messages from the customer don't reopen it and don't notify anyone. You still see them in the conversation.

### Priority

Set a priority from **Priority** in the **⋯** menu, or on the details panel's **Conversation** tab. The choices are **Urgent**, **High**, **Medium**, **Low** and **No priority**.

## Change many conversations at once {#bulk}

Hover over a customer's photo in the list to show a checkbox, and tick the conversations you want. The top of the list turns into a bar:

| Button | Does |
| --- | --- |
| **Resolve** | Resolves them all. On the **Resolved** tab, it's **Reopen**. |
| **Snooze** | The same choices as for one conversation. |
| **Assign** | **Assign to me**, a teammate, or **Unassign**. |
| **Run a macro** | Runs one of your [macros](/docs/inbox/macros) on each, up to 25 at a time. |
| **Label** | Adds a label to each. |

You can change up to 100 conversations at once. If some can't be changed, for example a teammate who can't see one of the inboxes, RelayDesk changes the rest and tells you: "8 updated, 2 couldn't be: …". Switching to another view or filter clears the selection.

## Start a conversation

Choose **New conversation** at the top right to write to a customer first. You can start conversations by email, or on WhatsApp with an approved template; customers start website chats, Messenger and Instagram conversations themselves. See [Email](/docs/channels/email#replying-by-email) and [WhatsApp](/docs/channels/whatsapp#start-a-conversation-on-whatsapp).

## With the API

[List conversations](/docs/api/conversations/list) takes the same filters as the inbox (status, inbox, team, label, priority, search text and sort), and [Update a conversation](/docs/api/conversations/update) changes status, assignee, team, priority and labels, or snoozes. To hear about changes as they happen, subscribe to the [`conversation_updated`](/docs/webhooks/events/conversation-updated) webhook.
