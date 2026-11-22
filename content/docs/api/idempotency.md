---
title: Idempotent requests
sidebarTitle: Idempotency
description: Networks fail, and when a POST times out you can't tell whether it worked. Send an Idempotency-Key, and retrying it can never send the customer the same reply twice.
keywords: idempotency-key, idempotent-replayed, retries, duplicate, double send, timeout, network error, 409, 422
---

## How it works {#how-it-works}

Add an `Idempotency-Key` header to a `POST` request, with a value you make up for that one operation. A UUID is a good choice. RelayDesk keeps the first response for that key for 24 hours. If the same request comes again with the same key, you get that saved response back and nothing happens a second time.

```bash title="cURL"
curl -X POST {{API_URL}}/conversations/42/messages \
  -H "Authorization: Bearer $RELAYDESK_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 8f14e45f-ceea-467a-9575-6f0c8a2d1b3e" \
  -d '{
    "body": "Your order has shipped. It should arrive on Thursday."
  }'
```

```python title="Python"
import os

import requests

response = requests.post(
    "{{API_URL}}/conversations/42/messages",
    headers={
        "Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}",
        "Idempotency-Key": "8f14e45f-ceea-467a-9575-6f0c8a2d1b3e",
    },
    json={"body": "Your order has shipped. It should arrive on Thursday."},
    timeout=30,
)
data = response.json()
if not response.ok:
    raise RuntimeError(f"{data['code']}: {data['error']} (request {data['requestId']})")
print(response.headers.get("Idempotent-Replayed"), data)
```

```js title="JavaScript"
const response = await fetch("{{API_URL}}/conversations/42/messages", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}`,
    "Content-Type": "application/json",
    "Idempotency-Key": "8f14e45f-ceea-467a-9575-6f0c8a2d1b3e",
  },
  body: JSON.stringify({ body: "Your order has shipped. It should arrive on Thursday." }),
})

const data = await response.json()
if (!response.ok) throw new Error(`${data.code}: ${data.error} (request ${data.requestId})`)
console.log(response.headers.get("Idempotent-Replayed"), data)
```

Every `POST` endpoint takes the header: [starting a conversation](/docs/api/conversations/create), [replying or adding a note](/docs/api/messages/create) and [creating a customer](/docs/api/contacts/create). It's optional, but worth sending whenever a duplicate would matter, which is most of the time: a second email to a customer can't be taken back.

## What gets saved {#what-gets-saved}

| The first request… | Retrying with the same key… |
| --- | --- |
| Succeeded (`2xx`) | Returns the saved response. Nothing is created or sent again. |
| Failed with a `4xx` error from the endpoint, like `validation_failed` | Returns the same error. Fix the request and use a new key. |
| Failed with a `5xx` error | Runs the request again. Errors on our side aren't saved, so a retry gets a real second try. |
| Is still running | Answers `409 idempotency_key_in_use`. Wait a moment and retry. |

Some requests are turned away before the key is looked at, so their answers aren't saved either: a missing or bad API key (`401`), missing permissions (`403`), the [rate limit](/docs/api/rate-limits) (`429`) and a malformed key (`400 invalid_idempotency_key`). Retrying those after you've fixed the cause works as if it were the first time.

## Replayed responses

A replay has the same status and body as the first response, and an extra header:

```http
HTTP/1.1 201 Created
Idempotent-Replayed: true
Request-Id: req_7Kd2WcQx9LmB4tRz1HvN
```

The `Request-Id` header is the replay's own; the body is a copy of the first response, so a saved error still carries the first request's `requestId`. Replays count against the rate limit like any request.

## Rules {#rules}

- **Keys are 1 to 255 printable ASCII characters, without spaces.** Anything else gets `400 invalid_idempotency_key`. A UUID always works.
- **Keys belong to the API key that sent them.** Two integrations with different API keys can't collide, even with the same value. A rolled API key is a new key, so it doesn't see the old one's saved responses.
- **A key is tied to its request:** the method, the path with its query string, and the body, byte for byte. Reusing a key for a different request gets `422 idempotency_key_reused`. The same JSON with its fields in another order, or different spacing, counts as a different request, so on a retry, send exactly the bytes you sent the first time.
- **Saved responses are kept for 24 hours.** After that, the key can be used again, for anything.
- **A first request that never finishes is let go after 5 minutes.** If the server restarted in the middle of it, say, a retry can go through after that.

These are the errors you can get back:

| Status | Code | When |
| --- | --- | --- |
| `400` | `invalid_idempotency_key` | The header is empty, longer than 255 characters, or has spaces or characters other than printable ASCII. |
| `409` | `idempotency_key_in_use` | The first request with this key hasn't finished yet. |
| `422` | `idempotency_key_reused` | The key was already used with a different method, path or body. |

:::response conversations.create 422

:::

## Other methods

Only `POST` requests use the header; on other methods it's ignored. They're safe to repeat as they are:

- `GET` only reads.
- A repeated `PATCH` sets the same values again. Values a conversation already has change nothing and send no webhook. A customer update sends `contact_updated` again, though, since it lists every field you sent.
- A repeated `DELETE` can't delete twice: the second one gets `404 not_found`.

## Making keys {#making-keys}

Make a new key for each operation, and keep it with the operation until it has succeeded, so every retry of *that* operation uses it. A random UUID works. Better still is a key made from the thing you're doing, which survives a restart of your program:

```js title="JavaScript"
// The same order always gets the same key, so the "shipped" reply goes out once, however often this runs.
const idempotencyKey = `order-${order.id}-shipped`
```

Bear in mind the 24 hours: the same key a week later is a new request. If you need "once ever", record what you've sent on your side.

> [!TIP]
> The retry helper on the [Rate limits](/docs/api/rate-limits#when-you-hit-it) page reuses one key across all the retries of a `POST` for you.
