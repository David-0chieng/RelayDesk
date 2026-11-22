---
title: Workspace
description: One call that says which workspace a key belongs to and what the key may do, and lists the inboxes, teammates, teams and labels whose IDs the other endpoints take.
keywords: whoami, me, check key, inboxes, teammates, agents, teams, labels, ids
---

[Get the workspace](/docs/api/workspace/get) answers two questions at once: which workspace, and which key, you're talking to, and what the IDs are of the things you'll refer to in other calls.

:::endpoints workspace

:::

## Checking a key

Any valid key can call it, whatever its [permissions](/docs/api/authentication#permissions). The `apiKey` part of the answer has the key's name, what it may do and when it expires, so a deploy script or a health check can confirm that the key in its environment works and can do what it needs:

```js title="JavaScript"
const response = await fetch(process.env.RELAYDESK_API_URL, {
  headers: { Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}` },
})
const workspace = await response.json()
if (!response.ok) throw new Error(`${workspace.code}: ${workspace.error} (request ${workspace.requestId})`)
if (workspace.apiKey.permissions.conversations !== "write") throw new Error(`"${workspace.apiKey.name}" can't reply to customers`)
```

A key that doesn't work gets one of the `401` codes in [Authentication errors](/docs/api/authentication#errors), not a workspace.

## Finding the IDs you need {#ids}

| To… | Use |
| --- | --- |
| [Start a conversation](/docs/api/conversations/create) | The `id` of an inbox whose `channel` is `email` or `whatsapp`, and that's `enabled`. |
| Assign a conversation, or act as a teammate | A teammate's `id`, as `assigneeId` or `authorId`. |
| Put a conversation on a team | A team's `id`, as `teamId`. |
| Label a conversation | A label's `name` or `id`, in `labels`. |
| Filter [List conversations](/docs/api/conversations/list) | An inbox, team or label `id`, as `inbox`, `team` or `label`. |

Inboxes come oldest first; teammates, teams and labels come in name order. `teammates` has everyone in the workspace, admins and agents alike. Their `availability` is what they've set for themselves (`online`, `busy` or `offline`), not whether they're signed in right now.

## Caching the answer

Inboxes, teammates, teams and labels change rarely, so it's fine to fetch them once and keep them for a few minutes. Nothing tells you when they change (there are no webhooks for settings), so refresh when something you look up isn't there: a label your code expects but the API refuses, say, with `400 validation_failed`.

## The workspace object

:::object Workspace

:::
