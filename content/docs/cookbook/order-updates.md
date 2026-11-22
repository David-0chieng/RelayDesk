---
title: Send order updates by email or WhatsApp
sidebarTitle: Order updates
description: When an order ships, find or add the customer in RelayDesk, then tell them it's on its way with an email or an approved WhatsApp template. Their replies come back to your team.
keywords: order shipped, shipping notification, transactional email, whatsapp template, order_update, outgoing conversation, find or create customer, upsert, idempotency key
---

When Mlima Coffee's warehouse marks an order as shipped, the customer should hear about it, and if they answer ("Can the rider come after 2pm?"), your team should see the answer in RelayDesk. This recipe sends the update through RelayDesk so that happens: customers who've agreed to WhatsApp get an approved template there, everyone else gets an email.

It does three things, in this order:

1. Finds the customer by your own customer ID, or adds them with it, so the update and any reply land on the profile your team already knows.
2. Starts an outgoing conversation with [Start a conversation](/docs/api/conversations/create): an email from your email inbox, or a template from your WhatsApp inbox.
3. Marks it **pending**, so updates don't fill your team's **Open** list. The customer's reply opens it again.

An Idempotency-Key made from the order number means a retry, a crash halfway through or a double click in your admin can't send the same update twice.

## What you need

- An email inbox in RelayDesk, and for WhatsApp, a WhatsApp inbox. See [Email](/docs/channels/email) and [WhatsApp](/docs/channels/whatsapp).
- For WhatsApp, an approved message template. WhatsApp only lets a business write first with a template, and only to people who've agreed to hear from it. This recipe uses one called `order_update`, in English, with two placeholders:

  ```text
  Hi {{1}}, your Mlima Coffee order {{2}} is on its way. Reply to this message if you have any questions.
  ```

- An API key with **Read & write** access to **Conversations** and **Customers**.
- Node.js 18 or later, or Python 3.9 or later with Requests (`pip install requests`).

## Build it

:::steps
### Find your inboxes' IDs

Call [Get the workspace](/docs/api/workspace/get) and look in `inboxes` for the ones with `"channel": "email"` and `"channel": "whatsapp"`. Put their IDs in the environment with your key:

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_EMAIL_INBOX_ID="1d7a6a1e-..."
export RELAYDESK_WHATSAPP_INBOX_ID="a7c41f0e-..."
```

### Add the API helper

The same helper as every recipe here: it sends your key, waits out [rate limits](/docs/api/rate-limits), and retries temporary failures with one [Idempotency-Key](/docs/api/idempotency).

```js title="JavaScript"
// relaydesk.mjs
import crypto from "node:crypto"

const API_URL = "{{API_URL}}"

export class RelayDeskError extends Error {
  constructor(status, body) {
    super(`${body.code}: ${body.error} (request ${body.requestId})`)
    this.status = status
    this.code = body.code
    this.fields = body.fields ?? {}
  }
}

/** Calls the RelayDesk API, retrying rate limits, network errors and 5xx responses. */
export async function relaydesk(path, { method = "GET", body, idempotencyKey } = {}) {
  const key = method === "POST" ? (idempotencyKey ?? crypto.randomUUID()) : undefined
  for (let attempt = 1; ; attempt++) {
    let response = null
    try {
      response = await fetch(API_URL + path, {
        method,
        headers: {
          Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(key ? { "Idempotency-Key": key } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      })
    } catch (error) {
      if (attempt === 5) throw error // The network failed or timed out. A retry reuses the key.
    }
    if (response) {
      const retry = response.status === 429 || response.status === 409 || response.status >= 500
      if (!retry || attempt === 5) {
        const data = await response.json()
        if (!response.ok) throw new RelayDeskError(response.status, data)
        return data
      }
    }
    // Wait as long as Retry-After says, or back off: 1, 2, 4, then 8 seconds.
    const seconds = Number(response?.headers.get("Retry-After")) || 2 ** (attempt - 1)
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  }
}
```

```python title="Python"
# relaydesk.py
import os
import time
import uuid

import requests

API_URL = "{{API_URL}}"


class RelayDeskError(Exception):
    def __init__(self, status, body):
        super().__init__(f"{body['code']}: {body['error']} (request {body['requestId']})")
        self.status = status
        self.code = body["code"]
        self.fields = body.get("fields", {})


def relaydesk(path, method="GET", body=None, params=None, idempotency_key=None):
    """Calls the RelayDesk API, retrying rate limits, network errors and 5xx responses."""
    headers = {"Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}"}
    if method == "POST":
        headers["Idempotency-Key"] = idempotency_key or str(uuid.uuid4())
    for attempt in range(1, 6):
        response = None
        try:
            response = requests.request(method, API_URL + path, json=body, params=params, headers=headers, timeout=30)
        except requests.RequestException:
            if attempt == 5:
                raise  # The network failed or timed out. A retry reuses the key.
        if response is not None:
            retry = response.status_code in (409, 429) or response.status_code >= 500
            if not retry or attempt == 5:
                data = response.json()
                if not response.ok:
                    raise RelayDeskError(response.status_code, data)
                return data
        # Wait as long as Retry-After says, or back off: 1, 2, 4, then 8 seconds.
        retry_after = response.headers.get("Retry-After") if response is not None else None
        time.sleep(int(retry_after) if retry_after else 2 ** (attempt - 1))
```

### Find or add the customer, then send the update

The API has no upsert, so `findOrCreateCustomer` looks the customer up by your ID with [List customers](/docs/api/contacts/list), and [creates](/docs/api/contacts/create) them if they aren't there. Two refusals are expected and handled:

- **Your ID is already taken**: another process added the same customer a moment ago. Look them up again and use that one.
- **The email address is already taken**: usually the customer wrote to you before you added them, so RelayDesk already has a profile for them without your ID. [Give that profile your ID](/docs/api/contacts/update) instead of making a second one, but only if they emailed you from the address, or your team added the profile. Anyone can type any address into your website chat, so a chat visitor's profile with the address proves nothing. In that case the update still goes out, and a teammate can merge the profiles later.

`notifyShipped` then starts the conversation. RelayDesk finds the customer by the email address or phone number in `to`, which is why they're added first, with the same address and number.

```js title="JavaScript"
// notify-shipped.mjs
import fs from "node:fs"
import { fileURLToPath } from "node:url"

import { RelayDeskError, relaydesk } from "./relaydesk.mjs"

/** The customer in RelayDesk, found by your own ID or added with it. Null if that isn't safe. */
export async function findOrCreateCustomer(customer) {
  const byId = `/contacts?${new URLSearchParams({ identifier: customer.id })}`
  const found = await relaydesk(byId)
  if (found.items.length) return found.items[0]
  try {
    return await relaydesk("/contacts", {
      method: "POST",
      body: { identifier: customer.id, name: customer.name, email: customer.email, phone: customer.phone },
    })
  } catch (error) {
    if (!(error instanceof RelayDeskError)) throw error
    // Another process added them a moment ago.
    if (error.fields.identifier) return (await relaydesk(byId)).items[0]
    if (!error.fields.email) throw error
    // They wrote to you before you added them: give that profile your ID, if it's safe to.
    const profile = await unclaimedProfile(customer.email)
    if (!profile) return null
    return relaydesk(`/contacts/${profile.id}`, { method: "PATCH", body: { identifier: customer.id, phone: profile.phone ?? customer.phone } })
  }
}

/**
 * The oldest profile with this address and none of your IDs, if it's safe to give it one: they
 * emailed you from the address, or your team added the profile. Anyone can type any address into
 * the website chat, so a chat visitor's profile doesn't count.
 */
async function unclaimedProfile(email) {
  const { items } = await relaydesk(`/contacts?${new URLSearchParams({ email, sort: "newest" })}`)
  for (const item of items.filter((candidate) => !candidate.identifier).reverse()) {
    const { channels } = await relaydesk(`/contacts/${item.id}`)
    if (!channels.length || channels.some((channel) => channel.channel === "email" && channel.handle === email)) return item
  }
  return null
}

/** Tells the customer their order is on its way: on WhatsApp if they've opted in, otherwise by email. */
export async function notifyShipped(order) {
  const { customer } = order
  await findOrCreateCustomer(customer)
  const firstName = customer.name.split(" ")[0]
  const message =
    customer.whatsappOptIn && customer.phone
      ? {
          inboxId: process.env.RELAYDESK_WHATSAPP_INBOX_ID,
          to: customer.phone,
          template: {
            name: "order_update",
            language: "en",
            params: [firstName, order.number],
            // The template's text with the values filled in. It's what your team sees in RelayDesk.
            preview: `Hi ${firstName}, your Mlima Coffee order ${order.number} is on its way. Reply to this message if you have any questions.`,
          },
        }
      : {
          inboxId: process.env.RELAYDESK_EMAIL_INBOX_ID,
          to: customer.email,
          subject: `Your order ${order.number} is on its way`,
          body: [
            `Hi ${firstName},`,
            "",
            `Your order ${order.number} has left the roastery and should reach you ${order.arrives}:`,
            "",
            ...order.items.map((item) => `- ${item}`),
            "",
            `Follow it here: ${order.trackingUrl}`,
            "",
            "If anything's wrong, reply to this email and we'll sort it out.",
          ].join("\n"),
        }

  // One key per order, so the customer hears about it once, however often this runs.
  const conversation = await relaydesk("/conversations", { method: "POST", body: message, idempotencyKey: `order-${order.number}-shipped` })

  // Nobody needs to act on an update: keep it out of the Open list until the customer replies.
  const current = await relaydesk(`/conversations/${conversation.id}`)
  if (current.status === "open" && !current.waitingSince) {
    await relaydesk(`/conversations/${conversation.id}`, { method: "PATCH", body: { status: "pending" } })
  }
  return conversation
}

// node notify-shipped.mjs order-KE-1042.json
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const order = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
  const conversation = await notifyShipped(order)
  console.log(`${order.number}: sent by ${conversation.channel} to ${conversation.contact.name}, conversation #${conversation.number}`)
}
```

```python title="Python"
# notify_shipped.py
import json
import os
import sys

from relaydesk import RelayDeskError, relaydesk


def find_or_create_customer(customer):
    """The customer in RelayDesk, found by your own ID or added with it. None if that isn't safe."""
    found = relaydesk("/contacts", params={"identifier": customer["id"]})
    if found["items"]:
        return found["items"][0]
    details = {"identifier": customer["id"], "name": customer["name"]}
    details.update({field: customer[field] for field in ("email", "phone") if customer.get(field)})
    try:
        return relaydesk("/contacts", method="POST", body=details)
    except RelayDeskError as error:
        # Another process added them a moment ago.
        if "identifier" in error.fields:
            return relaydesk("/contacts", params={"identifier": customer["id"]})["items"][0]
        if "email" not in error.fields:
            raise
        # They wrote to you before you added them: give that profile your ID, if it's safe to.
        profile = unclaimed_profile(customer["email"])
        if not profile:
            return None
        return relaydesk(f"/contacts/{profile['id']}", method="PATCH", body={"identifier": customer["id"], "phone": profile["phone"] or customer.get("phone")})


def unclaimed_profile(email):
    """The oldest profile with this address and none of your IDs, if it's safe to give it one: they
    emailed you from the address, or your team added the profile. Anyone can type any address into
    the website chat, so a chat visitor's profile doesn't count."""
    items = relaydesk("/contacts", params={"email": email, "sort": "newest"})["items"]
    for item in reversed([item for item in items if not item["identifier"]]):
        channels = relaydesk(f"/contacts/{item['id']}")["channels"]
        if not channels or any(channel["channel"] == "email" and channel["handle"] == email for channel in channels):
            return item
    return None


def notify_shipped(order):
    """Tells the customer their order is on its way: on WhatsApp if they've opted in, otherwise by email."""
    customer = order["customer"]
    find_or_create_customer(customer)
    first_name = customer["name"].split(" ")[0]
    if customer.get("whatsappOptIn") and customer.get("phone"):
        message = {
            "inboxId": os.environ["RELAYDESK_WHATSAPP_INBOX_ID"],
            "to": customer["phone"],
            "template": {
                "name": "order_update",
                "language": "en",
                "params": [first_name, order["number"]],
                # The template's text with the values filled in. It's what your team sees in RelayDesk.
                "preview": f"Hi {first_name}, your Mlima Coffee order {order['number']} is on its way. Reply to this message if you have any questions.",
            },
        }
    else:
        lines = [
            f"Hi {first_name},",
            "",
            f"Your order {order['number']} has left the roastery and should reach you {order['arrives']}:",
            "",
            *[f"- {item}" for item in order["items"]],
            "",
            f"Follow it here: {order['trackingUrl']}",
            "",
            "If anything's wrong, reply to this email and we'll sort it out.",
        ]
        message = {
            "inboxId": os.environ["RELAYDESK_EMAIL_INBOX_ID"],
            "to": customer["email"],
            "subject": f"Your order {order['number']} is on its way",
            "body": "\n".join(lines),
        }

    # One key per order, so the customer hears about it once, however often this runs.
    conversation = relaydesk("/conversations", method="POST", body=message, idempotency_key=f"order-{order['number']}-shipped")

    # Nobody needs to act on an update: keep it out of the Open list until the customer replies.
    current = relaydesk(f"/conversations/{conversation['id']}")
    if current["status"] == "open" and not current["waitingSince"]:
        relaydesk(f"/conversations/{conversation['id']}", method="PATCH", body={"status": "pending"})
    return conversation


# python notify_shipped.py order-KE-1042.json
if __name__ == "__main__":
    with open(sys.argv[1]) as file:
        order = json.load(file)
    conversation = notify_shipped(order)
    print(f"{order['number']}: sent by {conversation['channel']} to {conversation['contact']['name']}, conversation #{conversation['number']}")
```

### Call it when an order ships

Call `notifyShipped(order)` from wherever an order becomes shipped: the button in your admin, the job that books the courier, or the webhook your shop platform sends. To try it from the command line, save an order in the shape the code expects:

```json title="order-KE-1042.json"
{
  "number": "KE-1042",
  "arrives": "on Thursday before 10am",
  "trackingUrl": "https://mlimacoffee.example/track/KE-1042",
  "items": ["2 × Kirinyaga AA, 1 kg", "1 × Mlima Espresso, 500 g"],
  "customer": {
    "id": "4821",
    "name": "Amina Hassan",
    "email": "amina@example.com",
    "phone": "+254712345678",
    "whatsappOptIn": false
  }
}
```

and run:

```bash
node notify-shipped.mjs order-KE-1042.json
# or: python notify_shipped.py order-KE-1042.json
```
:::

## Test it

The first run adds Amina, emails her and prints the conversation:

```text
KE-1042: sent by email to Amina Hassan, conversation #44
```

Run the same command again. It prints the same conversation number, and no second email goes out: RelayDesk answered with the response it saved for the key `order-KE-1042-shipped`.

In RelayDesk, the conversation is in your email inbox under **Pending**. Its activity says your key started it and marked it pending, and the email is its first message. Amina's profile has her customer ID, 4821. When she replies to the email, the conversation moves back to **Open**.

Now set `"whatsappOptIn": true` and change the order number, so it's a new update. The conversation starts in your WhatsApp inbox, and its first message is the template's preview:

```text
KE-1043: sent by whatsapp to Amina Hassan, conversation #45
```

Sending happens after the API has answered, so a problem shows up on the message rather than as an error. To see how it went, [list the conversation's messages](/docs/api/messages/list) a few seconds later:

```bash
curl "{{API_URL}}/conversations/45/messages?limit=5" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY"
```

The template message's `status` moves from `pending` to `sent`, `delivered` and `read` as WhatsApp reports back. If WhatsApp refused it, for example because the template isn't approved in that language, it's `failed` and `error` says why.

## How it behaves

- **Who it's from.** The update is sent by your API key, and RelayDesk shows the key's name on it. To send it as a teammate instead, add `authorId` with their ID: the conversation is then assigned to them, so the customer's reply goes to their queue.
- **Where replies go.** An email reply threads into the same conversation and reopens it. On WhatsApp, the customer's reply arrives in their WhatsApp conversation and opens a 24-hour window in which your team can answer freely.
- **The template's preview** is only what your team sees in RelayDesk. WhatsApp builds the message the customer gets from the approved template and `params`, so keep the preview's wording in step with the template.
- **Phone numbers.** Save them with the country code, like `+254712345678`. RelayDesk keeps the digits and `+`, and matches a WhatsApp conversation to the customer whose number is `+` and the same digits.
- **Your own customer ID** is stored as the customer's `identifier`. It's how this recipe finds them next time, and how [identity verification](/docs/chat/identity-verification) matches them when they chat on your website while signed in.

## Running it in production

- **Idempotency.** RelayDesk keeps the response to `order-KE-1042-shipped` for 24 hours, which covers retries and reruns of the same job. Past that, the same key works again, so also record in your own database that the update went out (say, a `shippedNotifiedAt` on the order) and check it before calling `notifyShipped`.
- **Same key, different text.** A key is tied to the exact request. If you send the update for KE-1042 again with different text within 24 hours, RelayDesk refuses it with `422 idempotency_key_reused`. That usually means a second, different update for one order: give it its own key, like `order-KE-1042-delayed`.
- **Failures you can't see in the response.** Check the first message's status a minute after sending, from a job, and alert someone when it's `failed`. Otherwise a bounced email or a refused template goes unnoticed, since the conversation is pending.
- **Auto-resolve.** If you've turned on [auto-resolve](/docs/automation/auto-resolve), it also resolves pending conversations where your team spoke last. That sends your auto-resolve message to the customer, and the satisfaction survey if surveys are on. If that's not what you want for updates, keep auto-resolve off, or leave updates open instead of pending.
- **WhatsApp rules.** Only message customers who've agreed to hear from you on WhatsApp; Meta's [opt-in requirements](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in) apply to every template. Order updates belong in a utility template, and Meta moves a utility template that includes marketing into the marketing category. RelayDesk fills in placeholders in the template's body only, so use a template without placeholders in its header or buttons.
- **Rate limits.** An update costs four requests for a customer RelayDesk already knows (find, send, and two to mark it pending) and five for a new one. At 300 requests a minute per key, that's about 60 updates a minute. Send a big batch, such as a morning's dispatch, from a queue at a steady pace, and let the helper wait when RelayDesk says to.
- **Secrets.** Keep `RELAYDESK_API_KEY` in your server's environment, and give this integration a key of its own.

## Related

:::cards
- icon:brand-whatsapp [WhatsApp](/docs/channels/whatsapp): Connect a number, and how templates and the 24-hour reply window work.
- icon:messages [Start a conversation](/docs/api/conversations/create): Every field for emails and templates, and each error.
- icon:refresh [Keep customers in sync](/docs/cookbook/sync-customers): Push your customer list and custom fields to RelayDesk, and hear about changes.
- icon:repeat-once [Idempotent requests](/docs/api/idempotency): How RelayDesk stores and replays responses for a key.
:::
