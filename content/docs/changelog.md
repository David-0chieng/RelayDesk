---
title: Changelog
description: Changes to the REST API, webhooks and website chat, newest first. Anything that could break working code is announced here before it happens.
keywords: release notes, what's new, updates, breaking changes, deprecations, history
---

What changed, newest first. [Versioning](/docs/api/versioning) explains what can change without notice and what can't.

## November 22, 2026 {#2026-11-22}

Fixes, mostly to things the first release got wrong. Two of them change behaviour your code might notice; they're marked.

### REST API {#2026-11-22-api}

- A path that doesn't exist now gets the usual JSON error, `404 not_found`, and a method an endpoint doesn't take gets `405 method_not_allowed` with an `Allow` header. Both used to answer without JSON or a `Request-Id`. See [Wrong paths and methods](/docs/api/errors#wrong-paths-and-methods).
- [Start a conversation](/docs/api/conversations/create) answers a body that isn't JSON with `invalid_json`, like every other endpoint, instead of `bad_request`. It also accepts a body without `direction`, which defaults to `outgoing` as documented.
- **Changed:** on Messenger and Instagram inboxes that use the human agent tag, a reply sent by the key itself now gets the same 24 hours as other automatic messages, since Meta allows the tag only on messages a person writes. Send the reply as a teammate with `authorId` for the 7 days. See [Reply windows](/docs/api/messages#reply-windows).
- For a WhatsApp customer with a [username](/docs/channels/whatsapp#usernames) whose number Meta doesn't share, `contactSourceId` is their business-scoped ID, like `KE.13491208655302741918`, and their channel's `handle` is `null`.

### Webhooks {#2026-11-22-webhooks}

- Retries keep to the [schedule](/docs/webhooks#retries) in quiet workspaces too: they also run after API requests and when messages arrive from your channels, not only while someone has RelayDesk open.
- Each attempt goes to the address RelayDesk checked, so a host name can't switch to a private network address between the check and the request.

### Website chat {#2026-11-22-chat}

- [`shutdown()`](/docs/chat/javascript-api#shutdown) closes the chat first if it's open: `close` fires, and on phones the page can scroll again. If there were unread replies, `unread` fires with `0`.
- **Changed:** [`boot()`](/docs/chat/javascript-api#boot) after `shutdown()` starts as a guest, even if the page set `RelayDeskSettings.user`. Pass `boot({ user })` to sign the next person in.
- The `hidden` attribute on `#relaydesk-chat` hides the chat.
- Visitors can attach PowerPoint files and WAV audio, and M4A voice notes that some browsers used to refuse. See [Attachments](/docs/chat/security#attachments).
- When the chat can't load, the console message says what to check: the widget key and inbox for a `404`, the network or your Content-Security-Policy when RelayDesk can't be reached.

## November 21, 2026 {#2026-11-21}

The first public release of the RelayDesk developer platform.

### REST API v1 {#2026-11-21-api}

- [Conversations](/docs/api/conversations), [messages](/docs/api/messages) and [customers](/docs/api/contacts): list, search, create, read and update. Reply, add notes, assign, label, snooze and resolve, as the key or as a teammate.
- [API keys](/docs/api/authentication) with per-resource permissions, an optional expiry, [rolling](/docs/api/authentication#rolling-keys) with a grace period of up to 7 days, and checksummed `rdk_` secrets that secret scanners can recognize.
- A `Request-Id` on every response, and a 14-day [request log](/docs/api/request-ids#request-log) in the dashboard.
- [Idempotent `POST` requests](/docs/api/idempotency) with the `Idempotency-Key` header.
- [Rate limits](/docs/api/rate-limits) of 300 requests a minute per key, with `X-RateLimit-*` and `Retry-After` headers.
- [Errors](/docs/api/errors) with stable codes, a message for each field that needs attention, and the request ID.
- Find a customer by your own ID or their email address, with `identifier` and `email` on [List customers](/docs/api/contacts/list).

### Webhooks {#2026-11-21-webhooks}

- Seven [events](/docs/webhooks/events) for conversations, messages, customers and ratings, [signed](/docs/webhooks/signatures) with HMAC-SHA256.
- Eight delivery attempts over about two days, a log of each webhook's recent deliveries, and one-click resend.
- Signing secrets can be rolled, with the old secret's signature sent in `X-RelayDesk-Signature-Previous` for 24 hours.

### Website chat {#2026-11-21-chat}

- A [JavaScript API](/docs/chat/javascript-api) to open the chat from your own buttons, follow unread replies, and sign visitors in and out. Opening the chat before it has loaded opens it as soon as it's ready.
- [Identity verification](/docs/chat/identity-verification) for signed-in customers, turned on per inbox.
- Works under a strict [Content Security Policy](/docs/chat/security), without `'unsafe-inline'` styles.

### Shared demo {#2026-11-21-demo}

- The sample workspace, Mlima Coffee, opens from the **Demo accounts** panel on the sign-in page (unless the deployment sets `DEMO_ACCOUNTS=off`). You can make API keys in it to try the API on realistic data. The demo is rebuilt about once a day, and its keys go with it.
- Webhooks are turned off in the demo, and replies on email, WhatsApp, Messenger and Instagram are marked sent without leaving RelayDesk. To try webhooks, create a workspace of your own.
