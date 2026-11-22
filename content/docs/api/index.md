---
title: API overview
sidebarTitle: Overview
description: A JSON REST API for your own servers. Read and update conversations, reply to customers, and keep customer profiles in step with the rest of your business.
keywords: rest, base url, introduction, conventions
---

## Base URL

```text
{{API_URL}}
```

Paths in this reference are written from the host, so `GET /api/v1/conversations` means `GET {{API_URL}}/conversations`. Use HTTPS in production.

## Endpoints

:::endpoints workspace

:::

:::endpoints conversations

:::

:::endpoints messages

:::

:::endpoints contacts

:::

Every endpoint page has a **Try it** button that sends a real request from your browser with a key you paste in, and shows the same call in cURL, Python, JavaScript, PHP, Go, Java and Ruby. The whole API is also described as [OpenAPI 3.1](/openapi.json), for Postman, Insomnia or a code generator.

## Requests

- Authenticate every request with an API key in the `Authorization` header: `Bearer rdk_…`. See [Authentication](/docs/api/authentication).
- Send bodies as JSON with `Content-Type: application/json`. Filters and paging go in the query string.
- Updates use `PATCH` and change only the fields you send. They reject fields they don't know, so a typo can't quietly do nothing.
- `POST` requests accept an `Idempotency-Key` header, so retrying after a timeout doesn't do the same thing twice. See [Idempotent requests](/docs/api/idempotency).

## Responses

- Responses are JSON. Successful creates answer `201 Created`; everything else that works answers `200 OK`.
- Lists come back a page at a time: `items`, `total`, `page` and `pageSize`. A conversation's messages come in batches instead, with `items` and `hasMore`. See [Pagination](/docs/api/pagination).
- Errors have a message for people, a `code` for your program, and a request ID. See [Errors](/docs/api/errors).

Every response has a `Request-Id` and `Cache-Control: no-store`. When the request was made with one of your keys, it also has the rate limit headers:

| Header | What it's for |
| --- | --- |
| `Request-Id` | A unique ID for this request, like `req_beDEuzSlUnLHoJHg2kbc`. Log it, and quote it when you ask for help. |
| `X-RateLimit-Limit` | How many requests this key can make each minute. |
| `X-RateLimit-Remaining` | How many are left in the current minute. |
| `X-RateLimit-Reset` | When the minute ends, in Unix seconds. |
| `Cache-Control: no-store` | Answers are never cached, by browsers or proxies. |

## Conventions

### IDs

Everything has an `id`, a UUID. Conversations also have a `number`, the #42 your team sees in the inbox, and every conversation endpoint accepts either: `/api/v1/conversations/42` and `/api/v1/conversations/90b0d12c-…` are the same conversation.

### Dates and times

Times are ISO 8601 strings in UTC with milliseconds, like `2026-11-21T08:19:39.046Z`. When you send one, include a timezone (`Z` or an offset like `+03:00`).

### Empty values

Fields are always present. A value that isn't set is `null`; text fields that can be blank, like a customer's company, are `""`.

### Acting as a teammate

Replies, notes and changes made with a key are shown in RelayDesk as done through the API, with the key's name. To show them as a teammate's instead, send `authorId` with their ID (find it with [Get the workspace](/docs/api/workspace/get)). The teammate must be able to work in the conversation's inbox, exactly as in the dashboard.

### Attachments

Files come with a full `url` you can download without a key. The link is signed, so it can't be guessed, but anyone who has it can open the file: treat it like the file itself.

## Calling from a browser {#browsers}

The API doesn't send CORS headers, so browsers won't let other websites call it. That's deliberate: a key in a web page is a key anyone can copy. Call the API from your server, and have your web pages talk to your server. (The **Try it** console works because it runs on this site, with a key you paste into your own browser tab.)

## Staying compatible {#compatibility}

We add things to the API without notice: new endpoints, new optional parameters, new fields in responses, new webhook events and new error codes. Write your code so that's harmless: ignore fields you don't know, and handle an unfamiliar `code` by its HTTP status. Anything that would break working code goes in a new version, announced in the [changelog](/docs/changelog). See [Versioning](/docs/api/versioning).
