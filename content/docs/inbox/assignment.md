---
title: Assignment
description: Who owns each conversation. Assign by hand or take conversations yourself, route them to teams, and let auto-assignment share new conversations among the teammates who are online.
keywords: assign, assignee, assign to me, round robin, auto-assignment, teams, availability, online, busy, offline, capacity, unassigned
---

Each conversation can have one assignee, the teammate responsible for answering it, and one team. Conversations without an assignee wait in **Unassigned** until someone takes them, or until auto-assignment gives them to the next teammate in line.

## Assign by hand

There are several ways to give a conversation an owner:

- The assign button in the conversation's header: **Assign to me**, any teammate who can work in this inbox, or **Unassigned**. A dot on each photo shows who's online.
- **Assignee** on the details panel's **Conversation** tab.
- **Assign** in the bar that appears when you [select several conversations](/docs/inbox/conversations#bulk).
- Replying: when you reply to a conversation nobody is assigned to, it's assigned to you.
- [Macros](/docs/inbox/macros) and [automation rules](/docs/automation/rules), with **Assign to**.

A conversation can be assigned to an admin, or to an agent who works in its inbox. Anyone else is turned away with a message like "Baraka Otieno doesn't have access to the WhatsApp inbox." Add them under **Who works in this inbox** in the inbox's settings first.

Each change shows in the conversation's activity, like "Wanjiru Kamau assigned this to Baraka Otieno" or "Baraka Otieno self-assigned this conversation". The new assignee is notified ("Wanjiru Kamau assigned #42 to you"), unless they assigned it to themselves or have turned that notification off.

## Teams

Teams group the people who handle one kind of work, like Billing, Orders & delivery or Wholesale at Mlima Coffee. Admins create them in **Settings → Teams** with a **Name**, an optional **Description**, the **Members**, and **Assign this team's conversations automatically**.

A conversation gets a team in one of these ways:

- **Route to team** in an inbox's settings gives every new conversation in that inbox the team.
- **Team**, in the **⋯** menu or on the details panel's **Conversation** tab, moves one conversation.
- Rules and macros can **Move to team**.

Each team has its own view in the sidebar. Agents see the teams they belong to there; admins see them all. Moving a conversation that nobody is assigned to into a team lets auto-assignment pick someone from that team, if the team has **Assign this team's conversations automatically** on.

## Auto-assignment {#auto-assignment}

Auto-assignment shares out conversations in turn among the teammates who are online, so nobody has to watch **Unassigned**.

### Turn it on

It needs two switches, and both start on:

1. **Assign new conversations automatically** in **Settings → General → Assignment**, for the whole workspace.
2. **Assign new conversations automatically** in each inbox's settings, in **Settings → Inboxes**.

### When it runs

Auto-assignment looks for someone when a conversation is open with nobody assigned, at these moments:

- a new conversation arrives;
- the customer writes to a pending, snoozed or resolved conversation and it opens again;
- someone reopens a conversation, or a snooze ends;
- someone moves the conversation to a team.

Conversations your team starts with **New conversation** are assigned to the person who started them. Conversations from blocked customers are never assigned.

### Who can get the conversation

A teammate is a candidate when all of these are true:

1. They work in the conversation's inbox.
2. If the conversation has a team, they're a member of it. A team with **Assign this team's conversations automatically** off gets no automatic assignment at all: its conversations wait unassigned in the team's view until someone takes them.
3. They're online: their availability is **Online** and they have RelayDesk open. Someone who closes RelayDesk stops counting as online within about 90 seconds.
4. They're under the **Most open conversations per person** limit, if you set one in **Settings → General → Assignment**. The limit counts every conversation assigned to them that isn't resolved: open, pending and snoozed, in every inbox. Leave it empty for no limit.

### Who gets it

Among the candidates, the conversation goes to whoever was given a conversation by auto-assignment longest ago. Someone who has never been auto-assigned one goes first. If two people are level, the one with fewer unresolved conversations wins. Conversations you assign by hand don't change anyone's turn.

The conversation shows "Assigned to Faith Njeri automatically" in its activity, and Faith is notified: "New conversation from Amina Hassan assigned to you".

### When nobody can take it

If no one qualifies, because everyone is busy, offline or at their limit, the conversation stays in **Unassigned**. For a new conversation, everyone in the inbox is notified instead. It isn't tried again later on its own: someone picks it up, or auto-assignment tries again the next time one of the moments above happens.

## Availability {#availability}

Set your availability from the menu at the top of the inbox, or from your name at the bottom of the sidebar:

| Availability | Means |
| --- | --- |
| **Online** | New conversations can be assigned to you. |
| **Busy** | Keep your conversations, but no new ones. |
| **Offline** | Nothing new is assigned to you. |

Availability only affects auto-assignment and the "We're online" line in your website chat. You can still be assigned conversations by hand whatever it says, and you see and answer conversations as usual. **Settings → Team members** shows each teammate's availability, or when they were last seen.

## When someone leaves the team

When an admin removes a teammate in **Settings → Team members**, their conversations that aren't resolved go back to **Unassigned**. Resolved conversations stay as they are.

## With the API

[Update a conversation](/docs/api/conversations/update) with `assigneeId` or `teamId` to assign it; [Get the workspace](/docs/api/workspace/get) lists your teammates' and teams' IDs. Every change sends a [`conversation_updated`](/docs/webhooks/events/conversation-updated) webhook that lists `assigneeId` or `teamId` in its `changes`.
