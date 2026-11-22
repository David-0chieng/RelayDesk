---
title: Versioning
description: The API's version is in its paths. Within /v1 we only add things, and anything that could break working code waits for a new version, announced in the changelog first.
keywords: version, v1, breaking changes, backwards compatible, deprecation, compatibility, stability
---

## What /v1 means

Every path starts with `/api/v1`, and that's the whole versioning scheme: there's no version header or date to pin. Everything in this reference, the [OpenAPI document](/openapi.json) included, describes `/v1` as it is today.

## What can change within /v1 {#what-changes}

Within a version we only make changes that working code can take in its stride. Anything else waits for a new version.

| We may do this at any time | Only in a new version, announced first |
| --- | --- |
| Add endpoints, and optional parameters to existing ones | Remove or rename an endpoint, parameter or field |
| Add fields to responses and webhook payloads | Change a field's type or meaning |
| Add webhook events, and values to lists like statuses and channels | Make an optional parameter required |
| Add error codes, and reword error messages | Change how signatures, keys or pagination work |

New behavior that you have to ask for, like a new optional parameter, can't affect requests that don't send it.

## Writing code that keeps working {#tolerant-code}

- **Ignore fields you don't recognize**, in responses and in webhook payloads. Don't fail validation on them, and don't depend on the order of fields in a JSON object.
- **Expect new values in lists.** A conversation's `channel` or a message's `type` can one day hold a value you haven't seen. Handle it with a sensible default (show it, skip it, log it) rather than crashing.
- **Branch on `code`, not on `error`.** Error messages are written for people and get reworded. Handle a code you don't know by its HTTP status. See [Errors](/docs/api/errors).
- **Treat IDs and keys as opaque strings.** Don't parse them or check their length.
- **Send only the fields you mean to change** in a `PATCH`. That's how updates are designed to work, and it keeps your requests valid when objects gain new fields.

## Webhooks

Webhook payloads follow the same rules: `data` can gain fields, and fields are never removed or retyped within `/v1`. New event types are only sent to a webhook once you tick them in its settings, so a new kind of event can't turn up at an endpoint that isn't expecting it. The one exception is `ping`, which **Send test** delivers whatever events the webhook has ticked. See [Event types](/docs/webhooks/events).

## How changes are announced

Every change to the API, webhooks and website chat goes in the [changelog](/docs/changelog), newest first. A new version would be announced there before it's available, with what changes and how to move across.
