---
title: Rate limits
description: Each API key can make 300 requests a minute. The headers on every response tell you where you stand, and a 429 tells you exactly how long to wait.
keywords: 429, too many requests, throttling, retry-after, x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset, backoff, quota
---

## How the limit works {#the-limit}

- **300 requests a minute, per API key.** Separate integrations with separate keys don't slow each other down. A rolled key is a new key, with a minute of its own.
- **The minute starts with the key's first request** and lasts 60 seconds. When it ends, the count starts again at the next request.
- **Every request counts**, including ones that fail and ones that are turned away for going over.
- **Requests with no key, or a key that doesn't exist, don't count** against any key: they get a `401` before the limit is checked. Requests made with an expired or revoked key do count, so a leaked key can't be tried at any speed.

The limit is checked as soon as the key is found, before its expiry, revocation or permissions.

## Rate limit headers {#headers}

Every response to a request made with one of your keys has these, even when the key has expired or been revoked:

| Header | Example | Meaning |
| --- | --- | --- |
| `X-RateLimit-Limit` | `300` | Requests allowed per minute. |
| `X-RateLimit-Remaining` | `298` | Requests left in the current minute. |
| `X-RateLimit-Reset` | `1795249239` | When the current minute ends, in Unix seconds (UTC). |
| `Retry-After` | `17` | Only on `429` responses: seconds to wait before trying again. |

## When you go over {#when-you-hit-it}

You get `429 Too Many Requests` with the code `rate_limited`:

:::response workspace.get 429

:::

Nothing was done, so it's always safe to send the request again once `Retry-After` seconds have passed. The [request log](/docs/api/request-ids#request-log) shows the first request turned away in each minute, not every one, so a runaway loop can't flood it.

This helper waits for `Retry-After` on a `429`, backs off on `409` and `5xx` responses, and reuses one [Idempotency-Key](/docs/api/idempotency) across the retries of a `POST`, so the request only takes effect once. It reads `RELAYDESK_API_URL`, set to `{{API_URL}}`, and `RELAYDESK_API_KEY`:

```js title="relaydesk.mjs"
// Retries rate-limited and temporary failures, reusing one Idempotency-Key so a POST happens once.
export async function relaydesk(path, { method = "GET", body } = {}) {
  const idempotencyKey = method === "POST" ? crypto.randomUUID() : undefined
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${process.env.RELAYDESK_API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const retryable = response.status === 429 || response.status === 409 || response.status >= 500
    if (!retryable || attempt === 5) {
      const data = await response.json()
      if (!response.ok) throw new Error(`${data.code}: ${data.error} (request ${data.requestId})`)
      return data
    }
    // Wait as long as Retry-After says, or back off: 1s, 2s, 4s, 8s.
    const seconds = Number(response.headers.get("Retry-After")) || 2 ** (attempt - 1)
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  }
}
```

Use it like `fetch`, with paths relative to the base URL:

```js title="JavaScript"
import { relaydesk } from "./relaydesk.mjs"

const open = await relaydesk("/conversations?status=open&pageSize=100")
await relaydesk("/conversations/42/messages", { method: "POST", body: { body: "Your order has shipped. It arrives on Thursday." } })
```

## Staying well under it {#staying-under}

- **Use webhooks instead of polling.** Rather than asking for new messages every few seconds, let RelayDesk [tell you](/docs/webhooks) when they arrive.
- **Ask for bigger pages.** `pageSize=100` gets four times as much per request as the default of 25. See [Pagination](/docs/api/pagination).
- **Cache what rarely changes.** The inboxes, teammates, teams and labels from [Get the workspace](/docs/api/workspace/get) can be fetched once and kept for a few minutes.
- **Spread out bulk jobs.** For a big import, a steady 4 requests a second (240 a minute) stays under the limit with room to spare.
- **Give each integration its own key**, so a busy sync can't use up the minute of the key that answers your customers.

> [!TIP]
> In long-running jobs, watch `X-RateLimit-Remaining` and slow down as it nears zero. That's gentler than waiting for a `429`.
