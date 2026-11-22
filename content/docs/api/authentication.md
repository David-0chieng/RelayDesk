---
title: Authentication
description: Every request carries an API key. Keys belong to your workspace, can do only what you allow, and can expire, be rolled without downtime, or be revoked in a click.
keywords: api key, bearer token, authorization header, permissions, scopes, read only, expiry, rotate, roll, revoke, leaked key, rdk_, secret scanning
---

## Sending your key {#sending-your-key}

Put the key in the `Authorization` header, after `Bearer`:

```http
GET /api/v1/conversations HTTP/1.1
Authorization: Bearer rdk_...
```

Only the header works. The API doesn't read keys from the query string or the body, so a key can't end up in a server log or a browser history by accident.

To check a key, call [Get the workspace](/docs/api/workspace/get). Any valid key can call it, whatever its permissions, and the answer says which workspace the key belongs to, what it may do and when it expires:

:::request workspace.get

:::

## Creating a key {#creating-keys}

Admins manage keys in **Settings → API & webhooks**. Agents don't see that page.

:::steps
### Choose New key

It's at the top of the **API keys** card.

### Name it after what uses it

Up to 60 characters, like "Shopify order sync". When you revoke the key one day, the name tells you what stops working. The name also appears in RelayDesk on every reply, note and change the key makes.

### Choose its permissions

**Full access**, **Read only**, or **Custom** to set each kind of data on its own. See [Permissions](#permissions).

### Choose when it expires

**No expiry**, or **7 days**, **30 days**, **60 days**, **90 days** or **1 year**. This can't be changed later; [roll](#rolling-keys) the key instead.

### Copy the key

Choose **Create key**. The key is shown once, with a cURL command to try it. Put it in your server's environment or your secrets manager, then choose **I've saved it**.
:::

RelayDesk keeps only a SHA-256 hash of the key, plus its first and last few characters so you can tell keys apart in the list (`rdk_L3eh5HDF…Kl57`). Nobody can read a key again after that dialog closes, us included. If you lose one, roll it or make a new one.

> [!TIP]
> Use one key per integration. Each one gets its own permissions and its own lines in the [request log](/docs/api/request-ids#request-log), and you can revoke it without touching the others.

## Permissions

Each key has an access level for each kind of data: **None**, **Read**, or **Read & write**. Read covers `GET` requests; every other method needs write.

| Data | Endpoints | Permission names |
| --- | --- | --- |
| Conversations | [Conversations](/docs/api/conversations), and their [messages and notes](/docs/api/messages) | `conversations:read`, `conversations:write` |
| Customers | [Customers](/docs/api/contacts) | `contacts:read`, `contacts:write` |
| Workspace | [Get the workspace](/docs/api/workspace/get) | Any valid key |

The presets are shortcuts: **Full access** is Read & write on both, and **Read only** is Read on both. A key needs access to at least one of the two, so a key that can do nothing can't be saved.

A request the key isn't allowed to make gets `403` with the code `insufficient_permissions`, and an `X-RelayDesk-Required-Permission` header that names what was missing:

:::response contacts.create 403

:::

To change what a key may do, choose **Edit** next to it. New permissions apply from the key's next request, with no need to deploy anything.

## Expiry

A key that expires limits the damage if it ever leaks. The list shows how long each key has left (**Expires in 12 days**, highlighted in its last two weeks), and from its expiry time the key gets `401` with the code `api_key_expired`:

```json
{
  "error": "This API key expired at 2027-02-19T09:32:03.736Z. An admin can make a new one in Settings → API & webhooks.",
  "code": "api_key_expired",
  "requestId": "req_Vq3ZbN8tK1wR6xHd4LmC"
}
```

Before then, roll it: the new key gets the same name, permissions and lifetime.

## Rolling a key {#rolling-keys}

Rolling swaps a key for a new secret without downtime. Choose **Roll** next to the key, pick how long the old secret keeps working in **Keep the old key working for**, and choose **Roll key**:

| Option | Use it when |
| --- | --- |
| **Stop it now** | The key has leaked. The old secret is revoked at once. |
| **1 hour** or **24 hours** (the default) | You can deploy the new key quickly. |
| **3 days** or **7 days** | The key lives in several places, or your deploys take a while. |

The new key is shown once, like a new one. It has the same name and permissions, and if the old key had an expiry, the new one gets the same lifetime counted from the roll.

Both secrets work until the time you picked (or the old key's own expiry, if that comes first). Meanwhile the list shows the old key as **Rolled · stops working in 23 hours**. After that, it gets `401 api_key_expired` with a message that says it was rolled and that you should use the key that replaced it. With **Stop it now**, it's revoked straight away and gets `api_key_revoked` instead.

- To end the grace period early, choose **Remove** next to the old key. It stops working at once.
- A key can be rolled once; next time, roll the key that replaced it.
- An expired key can't be rolled. Make a new key instead.

## Revoking a key {#revoking-keys}

**Revoke** stops a key at once and for good: its next request gets `401` with the code `api_key_revoked`. The key leaves the list. Keys that have already stopped working (expired, or rolled and past their grace period) stay in the list until you **Remove** them.

## Seeing where a key is used {#last-used}

Each key in the list shows who created it, and when it was last used and from which IP address (or **never used**). That's refreshed at most once a minute per address, by requests the key was allowed to make. It helps you spot the keys nobody uses any more, and a key turning up from an address you don't recognize. For every individual request, see the [request log](/docs/api/request-ids#request-log).

## What keys look like {#key-format}

Keys start with `rdk_`, then 30 random letters and digits, then a 6-character checksum. The prefix makes a leaked key easy to recognize; the checksum lets RelayDesk turn away a mistyped key without looking it up.

```text
rdk_ + 30 random characters + 6-character checksum

Pattern for today's keys: \brdk_[0-9A-Za-z]{36}\b
```

Add the pattern to your secret-scanning tools, for example as a custom pattern in GitHub secret scanning, to catch keys before they're pushed. In your own code, treat keys as opaque strings and don't check their length: keys made before checksums existed are `rdk_` plus 40 characters, and still work.

## Authentication errors {#errors}

All of these answer `401` with a `WWW-Authenticate: Bearer realm="RelayDesk API"` header. When a key was sent, the header adds `error="invalid_token"`, or `error="invalid_request"` when the `Authorization` header itself is malformed.

| Code | What happened |
| --- | --- |
| `authentication_required` | There's no `Authorization` header. |
| `invalid_authorization_header` | The header isn't `Bearer` followed by a key. |
| `invalid_api_key` | The key doesn't exist, or part of it is missing. |
| `api_key_expired` | The key reached its expiry time, or it was rolled and its grace period ended. |
| `api_key_revoked` | Someone revoked the key, or rolled it with **Stop it now**. |

A key that works but isn't allowed to do something gets `403 insufficient_permissions`, [above](#permissions). Every code is on the [Errors](/docs/api/errors) page.

Keys made in the shared demo workspace last as long as the demo does: it's rebuilt about once a day, and from then on its old keys get `invalid_api_key`.

## Keeping keys safe {#best-practices}

- Keep keys in environment variables or a secrets manager, never in source code. The examples in these docs read `RELAYDESK_API_KEY` for that reason.
- Never put a key in a web page, a mobile app or anything else that runs on a customer's device. The website chat doesn't need one, and browsers won't let other websites call the API anyway (see [Calling from a browser](/docs/api#browsers)).
- Give each key the least it needs: a reporting script needs **Read only**, not **Full access**.
- Give keys an expiry, and roll them on a schedule.
- Look through the [request log](/docs/api/request-ids#request-log) now and then for requests you don't recognize.

> [!CAUTION]
> If a key leaks, roll it with **Stop it now** (or revoke it), deploy the new key, then check the request log for anything the old key did that you didn't.
