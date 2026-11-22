---
title: Macros
description: Do several things to a conversation in one click, like sending the refund reply, adding a label and resolving. Personal macros for your own routine, shared ones for the whole team.
keywords: macros, one-click actions, shortcuts, bulk actions, refund, resolve, automation
---

A macro is a named list of actions that runs on a conversation in one click. Mlima Coffee's "Refund and close" adds the `refund` label, sends the refund message and resolves the conversation. "New wholesale lead" moves it to the Wholesale team, assigns it to Achieng, who looks after café accounts, adds the `wholesale` label and applies the team's SLA policy.

Macros run when someone chooses them. For things that should happen on their own whenever a conversation arrives or changes, use [automation rules](/docs/automation/rules) instead.

## Run a macro

In a conversation, choose the lightning button in the header. **Run a macro** lists the team's **Shared** macros and **Yours**, each with a summary of what it does, and a search box once there are more than five. Choose one and it runs straight away.

To run a macro on several conversations, tick them in the list and choose **Run a macro** in the bar that appears. One run can cover up to 25 conversations.

When it's done, RelayDesk says "Ran “Refund and close”", or "Ran “Refund and close” on 4 conversations".

## What happens when a macro runs

- The conversation's activity first records "Faith Njeri ran the macro “Refund and close”", then a line for each change.
- The actions run in the order they're listed, as the person who ran the macro. A message it sends is a reply from them, and assigns an unassigned conversation to them, exactly as if they'd typed it.
- If a step can't be done, the others still run, and you're told which one failed and why: "“Refund and close” ran, but “Send a message” didn't work: It's been more than 24 hours since the customer's last message, so WhatsApp only allows an approved template now." With several conversations, the message says which one, like "on #42".

## Create a macro

Anyone can make macros for themselves; admins can also share them with the team.

:::steps
### Choose New macro

Go to **Settings → Macros** and choose **New macro**.

### Name it

Give it a **Name** people will recognize in a list, up to 80 characters, like "Refund and close".

### Choose who can use it

Admins choose under **Who can use it**: **Only me**, a shortcut for your own work, or **Everyone on the team**, which everyone can run and only admins can change. Agents' macros are always their own.

### Add the actions

Add up to 20 actions with **Add an action**, in the order they should run, and remove one with its **×**. Then choose **Save macro**.
:::

## Actions

| Action | What it does |
| --- | --- |
| **Send a message** | Replies to the customer, with [variables](#variables) filled in. Fails when the conversation's reply window has closed. |
| **Add a private note** | Adds a note for your team, with variables filled in. |
| **Assign to** | Assigns a teammate, or **Whoever runs the macro**. The teammate needs access to the conversation's inbox. |
| **Move to team** | Gives the conversation a team. |
| **Add labels** | Adds one or more labels. |
| **Remove labels** | Removes one or more labels. |
| **Change status to** | **Open**, **Pending**, **Snoozed** or **Resolved**. **Snoozed** snoozes until the customer replies; for a set time, use **Snooze for (hours)**. |
| **Set priority to** | **No priority**, **Low**, **Medium**, **High** or **Urgent**. |
| **Snooze for (hours)** | Snoozes for 1 to 720 hours from when the macro runs. |
| **Mute the conversation** | New messages from the customer won't reopen it or notify anyone. |
| **Apply SLA policy** | Puts the conversation on one of your [SLA policies](/docs/automation/sla-policies). |

Order matters. Put **Change status to: Resolved** after **Send a message**, so the conversation is resolved once the reply has gone, and the satisfaction survey, if you send one, comes after your last word.

### Variables in messages and notes {#variables}

**Send a message** and **Add a private note** fill in the same variables as [saved replies](/docs/inbox/saved-replies#variables), with the details of each conversation the macro runs on and of the person running it:

```text
Hi {{contact.first_name | there}}, your refund is on its way. M-Pesa refunds arrive within 24 hours. {{agent.first_name}}
```

A customer with no name gets the fallback: "Hi there".

## Manage macros

![Settings → Macros, with three macros shared with the team and one of your own](/docs/settings-macros.webp)

**Settings → Macros** lists the macros you can run in two groups, **Shared with the team** and **Only you**, each with a summary of its actions and how often it's been used, like "Used 17 times, last yesterday".

You can edit or delete your own macros. Shared macros can be changed only by admins, and deleting one removes it for everyone; conversations it already changed stay as they are. When a teammate is removed from the workspace, their personal macros go with them.
