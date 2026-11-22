---
title: Changelog
description: Changes to the REST API, webhooks and website chat, newest first. Anything that could break working code is announced here before it happens.
keywords: release notes, what's new, updates, breaking changes, deprecations, history
---

What changed, newest first. [Versioning](/docs/api/versioning) explains what can change without notice and what can't.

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
