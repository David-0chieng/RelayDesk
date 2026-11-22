---
title: Pagination
description: Lists of conversations and customers come in numbered pages. A conversation's messages come in batches that you walk back through, from the newest.
keywords: page, pageSize, total, hasMore, before, limit, cursor, offset, every page, sync
---

## Pages {#pages}

[List conversations](/docs/api/conversations/list) and [List customers](/docs/api/contacts/list) return one page at a time. They take two query parameters:

| Parameter | Default | Values |
| --- | --- | --- |
| `page` | `1` | Which page, from 1 up to 10,000. |
| `pageSize` | `25` | How many items on a page, from 1 to 100. |

The response wraps the page's items with the numbers you need to know when to stop:

:::response conversations.list 200

:::

| Field | What it is |
| --- | --- |
| `items` | This page's items. Empty when you ask for a page past the end. |
| `total` | How many items match your filters, across all pages. |
| `page` | The page you asked for. |
| `pageSize` | The page size used. |

A `page` or `pageSize` outside those ranges gets `400 validation_failed`, with the parameter named in `fields`.

### Getting every page {#every-page}

Keep asking for the next page until you've had `total` items, or a page comes back empty. These examples read `RELAYDESK_API_URL`, set to `{{API_URL}}`, and `RELAYDESK_API_KEY`:

```js title="JavaScript"
// Every customer, 100 at a time.
async function allCustomers() {
  const customers = []
  for (let page = 1; ; page++) {
    const response = await fetch(`${process.env.RELAYDESK_API_URL}/contacts?sort=newest&pageSize=100&page=${page}`, {
      headers: { Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}` },
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`${data.code}: ${data.error} (request ${data.requestId})`)
    customers.push(...data.items)
    if (page * data.pageSize >= data.total || data.items.length === 0) return customers
  }
}

console.log((await allCustomers()).length)
```

```python title="Python"
import os

import requests

API = os.environ["RELAYDESK_API_URL"]
HEADERS = {"Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}"}


def all_customers():
    """Every customer, 100 at a time."""
    page = 1
    while True:
        response = requests.get(f"{API}/contacts", params={"sort": "newest", "pageSize": 100, "page": page}, headers=HEADERS, timeout=30)
        response.raise_for_status()
        data = response.json()
        yield from data["items"]
        if page * data["pageSize"] >= data["total"] or not data["items"]:
            return
        page += 1


print(sum(1 for _ in all_customers()))
```

At 100 items a page, a workspace with 12,000 customers takes 120 requests, well inside the [rate limit](/docs/api/rate-limits) of 300 a minute.

### Lists change while you page through them {#consistency}

Pages are counted from the start of the list each time you ask, so anything that moves an item while you're paging shifts everything after it along by one.

- **Customers:** sort by `newest`. That's the order they were added, which never changes, and customers added at the same moment are always in the same order. A customer added while you're paging pushes the rest along, so you may see someone twice, but you won't miss anyone unless a customer is deleted or merged in the meantime.
- **Conversations:** every sort uses the time of the latest message, which changes whenever a message arrives, so a busy inbox reshuffles while you page. Skip IDs you've already seen, and follow up with a [webhook](/docs/webhooks) or a second pass for anything that changed.

For keeping a copy of your data up to date, webhooks are the better tool: they tell you about each change as it happens.

## Messages {#messages}

[List messages](/docs/api/messages/list) returns a conversation's newest messages, oldest first, so you can show them as a chat shows them. Instead of page numbers, you walk backwards from the newest:

| Parameter | Default | Values |
| --- | --- | --- |
| `limit` | `60` | How many messages, from 1 to 200. |
| `before` | | The ID of a message in this conversation. You get the messages sent before it. |

The response has `items` and `hasMore`. When `hasMore` is `true`, there are older messages: ask again with `before` set to the ID of the first (oldest) message you have.

```bash title="cURL"
curl "{{API_URL}}/conversations/42/messages?limit=50&before=71a9a5b2-a573-4c93-a839-330389513736" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY"
```

Messages that arrive while you're walking back don't disturb it: they're newer than everything you're asking for. Messages sent at the same moment keep a fixed order, so none is repeated or skipped at the edge of a batch. A `before` that isn't a message in this conversation gets `400 validation_failed`.

To load a whole conversation:

```js title="JavaScript"
// A conversation's whole history, newest batch first, oldest message first in the result.
async function wholeConversation(id) {
  let before = null
  let messages = []
  do {
    const query = new URLSearchParams({ limit: "200", ...(before ? { before } : {}) })
    const response = await fetch(`${process.env.RELAYDESK_API_URL}/conversations/${id}/messages?${query}`, {
      headers: { Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}` },
    })
    const data = await response.json()
    if (!response.ok) throw new Error(`${data.code}: ${data.error} (request ${data.requestId})`)
    messages = [...data.items, ...messages]
    before = data.hasMore ? data.items[0].id : null
  } while (before)
  return messages
}

console.log((await wholeConversation(process.argv[2] ?? "1")).length)
```

There's no parameter for messages *after* a given one. To catch up on a conversation, ask for the newest batch and keep the messages you haven't seen, or subscribe to [`message_created`](/docs/webhooks/events/message-created).
