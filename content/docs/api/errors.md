---
title: Errors
description: When a request fails, the status code says what kind of problem it is, and the body says exactly what went wrong, with a sentence for people, a code for your program and the request's ID.
keywords: error codes, status codes, 400, 401, 403, 404, 405, 409, 422, 429, 500, validation_failed, bad_request, not_found, method_not_allowed, retry
---

## The error object {#the-error-object}

Every failed request answers with the same JSON body: what went wrong in plain words, a stable `code`, and the ID of the request.

:::object Error

:::

Branch on `code`, never on the text of `error`. The wording can change to be clearer; codes don't. New codes can appear over time, so treat one you don't know by its HTTP status.

## Validation errors

When the problem is with what you sent, the status is `400`, `code` is `validation_failed`, and `fields` has a message for each field or query parameter that needs attention:

:::object ValidationError

:::

- Each field gets one message, the first problem found with it.
- A nested field is reported under its top-level name: a bad `from.email` when [starting a conversation](/docs/api/conversations/create) shows up as `from`.
- `PATCH` endpoints refuse fields they don't know, so a typo can't quietly do nothing. Those show up too, as "Unknown field. Check the spelling against the docs."

Some validation errors are about one thing, and say so in `error` instead of "Some fields need attention.":

:::response contacts.create 400

:::

## HTTP status codes {#status-codes}

| Status | Meaning | Retry? |
| --- | --- | --- |
| `200 OK` | It worked. | |
| `201 Created` | It worked, and made something new. | |
| `400 Bad Request` | Something about the request is wrong: a field, a parameter, the JSON itself, or what you asked for can't be done right now. | No: fix the request first. |
| `401 Unauthorized` | The API key is missing, wrong, expired or revoked. | No |
| `403 Forbidden` | The key works, but isn't allowed to do this. | No |
| `404 Not Found` | There's nothing with that ID (or number) in your workspace, or no endpoint at that path. | No |
| `405 Method Not Allowed` | The endpoint exists, but not with that method. The `Allow` header lists the methods it takes. | No |
| `409 Conflict` | A request with the same `Idempotency-Key` is still running. | Yes, after a moment. |
| `422 Unprocessable Content` | This `Idempotency-Key` was already used for a different request. | No: use a new key. |
| `429 Too Many Requests` | The key made too many requests this minute. | Yes, after `Retry-After` seconds. |
| `500 Internal Server Error` | Something broke on our side. | Yes, with backoff. |

`400` covers two kinds of problem. `validation_failed` means a field is missing or malformed. `bad_request` means the request was well formed but can't be done as asked: a WhatsApp reply after the customer's 24-hour window has closed, a conversation in an inbox that's turned off, or a customer with more than 30 custom fields. Its `error` says which.

## Error codes {#error-codes}

:::error-codes

:::

Each endpoint's page lists the errors that endpoint can return, and when.

## Wrong paths and methods {#wrong-paths-and-methods}

A typo in the path or the method gets the same error object as everything else, with a `Request-Id`:

- A path that doesn't exist, like `/api/v1/customers`, gets `404` with the code `not_found`: "There's no GET /api/v1/customers endpoint. Every endpoint is listed at {{BASE_URL}}/docs/api."
- A method an endpoint doesn't take, like `PUT /api/v1/conversations/42`, gets `405` with the code `method_not_allowed`: "/api/v1/conversations/42 doesn't take PUT. Use GET or PATCH." The `Allow` header lists the same methods.

The key is checked first, so without a valid key both answer `401`. A response from something in front of RelayDesk, like a proxy that times out, may still not be JSON: check the status before you parse, or catch the parse error.

## Handling errors {#handling-errors}

A pattern that holds up well:

- **400, 401, 403, 404, 405 and 422:** don't retry. Log the `code`, `error` and `requestId`, and fix the cause. The same request will fail the same way.
- **409 and 429:** wait and retry. For `429`, the `Retry-After` header says how many seconds; see [Rate limits](/docs/api/rate-limits).
- **500 and up, and network errors:** retry a few times with growing waits (1s, 2s, 4s…). For `POST` requests, send an [Idempotency-Key](/docs/api/idempotency), so a retry can't create something twice.

```js title="JavaScript"
const response = await fetch(url, options)
const data = await response.json().catch(() => null) // a proxy in between might not answer with JSON
if (!response.ok) {
  // e.g. "validation_failed: Some fields need attention. (request req_XlJFcXxKlMUV4rrSW8Lz)"
  console.error(`${data?.code ?? response.status}: ${data?.error ?? response.statusText} (request ${response.headers.get("Request-Id")})`, data?.fields ?? "")
}
```

The `relaydesk()` helper on the [Rate limits](/docs/api/rate-limits#when-you-hit-it) page does the retrying for you.

## Request IDs in errors

`requestId` in the body is the same as the `Request-Id` header. Log it with every failure, and quote it when you ask for help: it finds the request in your workspace's [request log](/docs/api/request-ids#request-log), with the key that made it, the error code and how long it took.

> [!NOTE]
> A response replayed for an [Idempotency-Key](/docs/api/idempotency) is a copy of the first one, so an error's `requestId` is the first request's. The `Request-Id` header is always the current request's.
