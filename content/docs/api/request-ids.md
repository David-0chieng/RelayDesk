---
title: Request IDs and logs
sidebarTitle: Request IDs
description: Every response carries a request ID, and the requests made with your keys are listed in the dashboard. Together they answer "what happened to that call?" in seconds.
keywords: request-id, requestId, request log, debugging, troubleshooting, support, logs
---

## Request IDs {#request-ids}

Every API response has a `Request-Id` header, like `req_IdDc6Y7RycgjEvY2TUHS`: `req_` and 20 letters and digits, unique to that one request. Errors repeat it in the body as `requestId`.

```http
HTTP/1.1 404 Not Found
Content-Type: application/json
Request-Id: req_IdDc6Y7RycgjEvY2TUHS
X-RateLimit-Limit: 300
X-RateLimit-Remaining: 297
X-RateLimit-Reset: 1795249239

{"error":"That conversation wasn't found.","code":"not_found","requestId":"req_IdDc6Y7RycgjEvY2TUHS"}
```

Log it with every failed call. It's the quickest way to find the request in the log below, and the one thing to send when you ask for help.

## The request log {#request-log}

**Settings → API & webhooks → Request log** lists the requests made with your workspace's keys, newest first. It shows the latest 50, keeps them for 14 days, and refreshes itself every 15 seconds. Only admins can see it.

| Column | Shows |
| --- | --- |
| Status | The HTTP status: green when it worked, amber for `4xx`, red for `5xx`. |
| Request | The method and path, with the query string. |
| Details | The error code if it failed, the name of the key that made it, how long it took, and the IP address it came from. |
| Request ID | Click it to copy. Under it, how long ago the request was made. |

Choose **Errors** to see only the requests that failed. It's the first place to look when an integration stops working: a run of `api_key_expired` or `insufficient_permissions` tells you straight away what changed. A request shows up a few seconds after it's answered.

Some requests aren't in the log:

- **Requests with no key, or a key that doesn't exist.** There's no way to tell which workspace they were meant for.
- **All but the first request over the [rate limit](/docs/api/rate-limits) in each minute.** A loop stuck on `429` shows up once, not 300 times.

Requests made with a revoked or expired key are in the log, so you can see what's still using it. Every response has a request ID either way.

> [!TIP]
> Before you revoke a key, look through the log for requests that name it. Whatever made them is what will stop working.

## Getting help {#getting-help}

When you contact us about an API problem, include:

- The request ID, or several if it keeps happening.
- Roughly when it happened, with your timezone.
- What you expected, and what you got instead.

Never send us an API key. The request ID is all we need, and if a key has been shared by mistake, [roll it](/docs/api/authentication#rolling-keys) with **Stop it now**.
