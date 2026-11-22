---
title: Conversations
description: Find, start and update conversations, and change their status, assignee, team, priority and labels.
keywords: tickets, threads, status, assign
---

A conversation is one thread with one customer, on one channel: a website chat, an email thread, a WhatsApp chat. Find them, start them, and change their status, assignee, team, priority and labels. What was said lives in [messages](/docs/api/messages).

:::endpoints conversations

:::

## IDs and numbers

Every conversation endpoint takes the conversation's `id` or its `number`, the #42 your team sees in the inbox. `/api/v1/conversations/42` and `/api/v1/conversations/90b0d12c-…` are the same conversation, so a number someone reads out on the phone is enough to look one up.

## What lists return

[List conversations](/docs/api/conversations/list) returns a summary of each one: the fields down to `createdAt`. [Getting](/docs/api/conversations/get), [starting](/docs/api/conversations/create) or [updating](/docs/api/conversations/update) a conversation returns the whole object, below.

## The conversation object

:::object Conversation

:::

## Webhooks

To hear about conversations instead of asking, subscribe to [`conversation_created`](/docs/webhooks/events/conversation-created), [`conversation_updated`](/docs/webhooks/events/conversation-updated) and [`conversation_resolved`](/docs/webhooks/events/conversation-resolved). See [Webhooks](/docs/webhooks).
