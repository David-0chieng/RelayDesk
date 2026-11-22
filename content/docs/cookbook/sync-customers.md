---
title: Keep customers in sync with your database
sidebarTitle: Sync customers
description: Push your customer list and its custom fields to RelayDesk, keyed by your own IDs, and use webhooks to link new customers to their accounts and pick up the details your team changes.
keywords: sync, crm, customer database, upsert, identifier, custom attributes, custom fields, backfill, pagination, contact_created, contact_updated, two-way sync
---

Mlima Coffee keeps its customer accounts in its own database: who they are, which coffee subscription they're on, and since when. Its support team wants that on every customer's profile in RelayDesk, so nobody has to ask "which plan are you on?". This recipe keeps the two in step, in both directions:

- **Your database to RelayDesk.** A sync adds each account as a customer, keyed by your own ID, with your fields as custom fields. It changes only what's different, so you can run it every night and whenever an account changes.
- **RelayDesk to your database.** A webhook handler hears about new and changed customers. When someone with an account emails you for the first time, it links their new profile to the account. When your team updates a phone number in RelayDesk, it copies it back.

## What you need

- An API key with **Read & write** access to **Customers**.
- A webhook in **Settings → API & webhooks**, subscribed to **Customer created** and **Customer updated**, and its signing secret. See [Webhooks](/docs/webhooks).
- Node.js 18 or later with Express (`npm install express`), or Python 3.9 or later with Flask and Requests (`pip install flask requests`).

## How customers line up

Each of your accounts becomes one RelayDesk customer. Your account ID goes in the customer's `identifier`, which no two customers can share, so it's how the sync finds them again. In RelayDesk it shows on the profile as **Customer ID**.

| Your database | RelayDesk customer | Notes |
| --- | --- | --- |
| `id` | `identifier` | Never changes. Also what [identity verification](/docs/chat/identity-verification) signs. |
| `name`, `email`, `phone`, `company` | The same fields | RelayDesk stores emails in lower case, and phone numbers as digits with a `+`. |
| `plan`, `createdAt` | `customAttributes.plan`, `customAttributes.customerSince` | Custom fields are text: up to 30, with names up to 40 characters and values up to 500. Your team sees them under **Custom fields**. |

## Build it

:::steps
### Add the API helper

The same helper as every recipe here: it sends your key, waits out [rate limits](/docs/api/rate-limits), and retries temporary failures.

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

### Stand in for your database

So the recipe runs as it is, "your database" is a JSON file with two functions to read and write it. Replace them with queries against your real one.

```js title="JavaScript"
// db.mjs
import fs from "node:fs"

const FILE = new URL("./users.json", import.meta.url)

export const loadUsers = () => JSON.parse(fs.readFileSync(FILE, "utf8"))
export const saveUsers = (users) => fs.writeFileSync(FILE, JSON.stringify(users, null, 2) + "\n")
```

```python title="Python"
# db.py
import json
from pathlib import Path

FILE = Path(__file__).with_name("users.json")


def load_users():
    return json.loads(FILE.read_text())


def save_users(users):
    FILE.write_text(json.dumps(users, indent=2, ensure_ascii=False) + "\n")
```

Three of Mlima Coffee's accounts, to start with:

```json title="users.json"
[
  {
    "id": "4821",
    "name": "Amina Hassan",
    "email": "amina@example.com",
    "phone": "+254 712 345 678",
    "company": "Kahawa Roasters",
    "plan": "wholesale",
    "createdAt": "2025-02-04"
  },
  {
    "id": "3307",
    "name": "Peter Njoroge",
    "email": "peter.njoroge@example.com",
    "phone": null,
    "company": "",
    "plan": "Nyeri Peaberry, 1 kg monthly",
    "createdAt": "2023-10-12"
  },
  {
    "id": "2950",
    "name": "Lucy Wairimu",
    "email": "lucy.wairimu@example.org",
    "phone": null,
    "company": "",
    "plan": "Kirinyaga AA, 500 g monthly",
    "createdAt": "2025-04-07"
  }
]
```

### Push your accounts to RelayDesk

`syncUser` works out what RelayDesk should have for one account, compares it with what RelayDesk has, and sends only the difference:

- **Not in RelayDesk yet:** [create the customer](/docs/api/contacts/create) with your ID. RelayDesk refuses if a customer already has that email address, which usually means they wrote to you before the account was synced. That profile gets your ID instead, as long as they emailed you from the address or your team added the profile. A profile where someone only typed the address into the website chat proves nothing, so the sync skips that account and tells you, for a teammate to check.
- **Already there:** [update](/docs/api/contacts/update) the fields that differ. Empty values in your database never clear what's in RelayDesk, so details your team added stay.
- **Custom fields** are replaced as a whole by an update, so the sync starts from the customer's current ones and changes only yours. Fields your team added by hand are kept.

Run on its own, the file does a full sync: it pages through every RelayDesk customer once, 100 at a time, then syncs each account against that list. That's one request per 100 customers, plus one for each account that needs a change.

```js title="JavaScript"
// sync-customers.mjs
import { fileURLToPath } from "node:url"

import { loadUsers } from "./db.mjs"
import { RelayDeskError, relaydesk } from "./relaydesk.mjs"

/** What RelayDesk should have for an account, written the way RelayDesk stores it. */
function desired(user) {
  const attributes = { plan: user.plan, customerSince: user.createdAt?.slice(0, 4) }
  return {
    name: user.name.trim(),
    email: user.email?.trim().toLowerCase() || null,
    phone: user.phone?.replace(/[^\d+]/g, "") || null,
    company: user.company?.trim() || null,
    customAttributes: Object.fromEntries(Object.entries(attributes).filter(([, value]) => value)),
  }
}

/** The fields to send so the customer matches the account. Empty values never clear anything. */
function changesFor(customer, wanted) {
  const changes = {}
  for (const field of ["name", "email", "phone", "company"]) {
    if (wanted[field] && wanted[field] !== customer[field]) changes[field] = wanted[field]
  }
  // An update replaces every custom field, so keep the ones your team added in RelayDesk.
  const customAttributes = { ...customer.customAttributes, ...wanted.customAttributes }
  if (JSON.stringify(customAttributes) !== JSON.stringify(customer.customAttributes)) changes.customAttributes = customAttributes
  return changes
}

export async function findCustomer(id) {
  const { items } = await relaydesk(`/contacts?${new URLSearchParams({ identifier: id })}`)
  return items[0] ?? null
}

/**
 * The oldest profile with this address and none of your IDs, if it's safe to give it one: they
 * emailed you from the address, or your team added the profile. Anyone can type any address into
 * the website chat, so a chat visitor's profile doesn't count.
 */
export async function unclaimedProfile(email) {
  const { items } = await relaydesk(`/contacts?${new URLSearchParams({ email, sort: "newest" })}`)
  for (const item of items.filter((candidate) => !candidate.identifier).reverse()) {
    const { channels } = await relaydesk(`/contacts/${item.id}`)
    if (!channels.length || channels.some((channel) => channel.channel === "email" && channel.handle === email)) return item
  }
  return null
}

/** Adds or updates one account's customer: "added", "linked", "updated", "unchanged" or "skipped". */
export async function syncUser(user, existing) {
  const wanted = desired(user)
  if (!existing) {
    const body = Object.fromEntries(Object.entries({ identifier: user.id, ...wanted }).filter(([, value]) => value))
    try {
      await relaydesk("/contacts", { method: "POST", body })
      return "added"
    } catch (error) {
      if (!(error instanceof RelayDeskError)) throw error
      if (error.fields.identifier) return syncUser(user, await findCustomer(user.id)) // added a moment ago
      if (!error.fields.email) throw error
      // The address is on a profile already, made before the account was synced: give it your ID.
      const profile = await unclaimedProfile(wanted.email)
      if (!profile) {
        console.warn(`Account ${user.id}: only a chat visitor's profile has ${wanted.email}. If it's them, give it Customer ID ${user.id}.`)
        return "skipped"
      }
      await relaydesk(`/contacts/${profile.id}`, { method: "PATCH", body: { identifier: user.id, ...changesFor(profile, wanted) } })
      return "linked"
    }
  }
  const changes = changesFor(existing, wanted)
  if (!Object.keys(changes).length) return "unchanged"
  await relaydesk(`/contacts/${existing.id}`, { method: "PATCH", body: changes })
  return "updated"
}

/** Every customer in RelayDesk, 100 at a time. */
async function* allCustomers() {
  for (let page = 1; ; page++) {
    const data = await relaydesk(`/contacts?sort=newest&pageSize=100&page=${page}`)
    yield* data.items
    if (page * data.pageSize >= data.total || !data.items.length) return
  }
}

// node sync-customers.mjs
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const known = new Map()
  for await (const customer of allCustomers()) if (customer.identifier) known.set(customer.identifier, customer)
  const users = loadUsers()
  const counts = { added: 0, linked: 0, updated: 0, unchanged: 0, skipped: 0 }
  for (const user of users) counts[await syncUser(user, known.get(user.id) ?? null)]++
  console.log(`Synced ${users.length} accounts: ${Object.entries(counts).map(([result, count]) => `${count} ${result}`).join(", ")}`)
}
```

```python title="Python"
# sync_customers.py
import re

from db import load_users
from relaydesk import RelayDeskError, relaydesk


def desired(user):
    """What RelayDesk should have for an account, written the way RelayDesk stores it."""
    attributes = {"plan": user.get("plan"), "customerSince": (user.get("createdAt") or "")[:4]}
    return {
        "name": user["name"].strip(),
        "email": (user.get("email") or "").strip().lower() or None,
        "phone": re.sub(r"[^\d+]", "", user.get("phone") or "") or None,
        "company": (user.get("company") or "").strip() or None,
        "customAttributes": {key: value for key, value in attributes.items() if value},
    }


def changes_for(customer, wanted):
    """The fields to send so the customer matches the account. Empty values never clear anything."""
    changes = {field: wanted[field] for field in ("name", "email", "phone", "company") if wanted[field] and wanted[field] != customer[field]}
    # An update replaces every custom field, so keep the ones your team added in RelayDesk.
    attributes = {**customer["customAttributes"], **wanted["customAttributes"]}
    if attributes != customer["customAttributes"]:
        changes["customAttributes"] = attributes
    return changes


def find_customer(user_id):
    items = relaydesk("/contacts", params={"identifier": user_id})["items"]
    return items[0] if items else None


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


def sync_user(user, existing):
    """Adds or updates one account's customer: "added", "linked", "updated", "unchanged" or "skipped"."""
    wanted = desired(user)
    if not existing:
        body = {key: value for key, value in {"identifier": user["id"], **wanted}.items() if value}
        try:
            relaydesk("/contacts", method="POST", body=body)
            return "added"
        except RelayDeskError as error:
            if "identifier" in error.fields:
                return sync_user(user, find_customer(user["id"]))  # added a moment ago
            if "email" not in error.fields:
                raise
            # The address is on a profile already, made before the account was synced: give it your ID.
            profile = unclaimed_profile(wanted["email"])
            if not profile:
                print(f"Account {user['id']}: only a chat visitor's profile has {wanted['email']}. If it's them, give it Customer ID {user['id']}.")
                return "skipped"
            relaydesk(f"/contacts/{profile['id']}", method="PATCH", body={"identifier": user["id"], **changes_for(profile, wanted)})
            return "linked"
    changes = changes_for(existing, wanted)
    if not changes:
        return "unchanged"
    relaydesk(f"/contacts/{existing['id']}", method="PATCH", body=changes)
    return "updated"


def all_customers():
    """Every customer in RelayDesk, 100 at a time."""
    page = 1
    while True:
        data = relaydesk("/contacts", params={"sort": "newest", "pageSize": 100, "page": page})
        yield from data["items"]
        if page * data["pageSize"] >= data["total"] or not data["items"]:
            return
        page += 1


# python sync_customers.py
if __name__ == "__main__":
    known = {customer["identifier"]: customer for customer in all_customers() if customer["identifier"]}
    users = load_users()
    counts = {"added": 0, "linked": 0, "updated": 0, "unchanged": 0, "skipped": 0}
    for user in users:
        counts[sync_user(user, known.get(user["id"]))] += 1
    print(f"Synced {len(users)} accounts: " + ", ".join(f"{count} {result}" for result, count in counts.items()))
```

When one account changes in your app, say at sign-up or when someone edits their profile, sync it on its own:

```js
import { findCustomer, syncUser } from "./sync-customers.mjs"

await syncUser(user, await findCustomer(user.id))
```

### Hear about changes in RelayDesk

The webhook handler checks each delivery's [signature](/docs/webhooks/signatures), answers straight away, then acts on two events:

- **`contact_created`, without your ID:** someone RelayDesk didn't know wrote in. If an account has their email address, and they wrote *from* that address, the handler gives the new profile your ID. The second check matters: anyone can type any address into your website chat, so an address on a chat visitor's profile proves nothing, while an email they sent does. The handler looks at the profile's `channels` with [Get a customer](/docs/api/contacts/get) to tell the two apart.
- **`contact_updated`, with your ID:** someone changed the customer. The handler copies back the fields you let your team own in RelayDesk, here `phone` and `company`, when they differ from your database.

```js title="JavaScript"
// customer-webhooks.mjs
import crypto from "node:crypto"

import express from "express"

import { loadUsers, saveUsers } from "./db.mjs"
import { RelayDeskError, relaydesk } from "./relaydesk.mjs"

// The fields your team may change in RelayDesk. For the rest, your database wins.
const FROM_RELAYDESK = ["phone", "company"]
const handled = new Set() // Delivery IDs already handled. Keep them in your database in production.

const app = express()

app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), (req, res) => {
  if (!verified(req)) return res.status(400).send("Invalid signature")
  const event = JSON.parse(req.body)
  res.sendStatus(200) // Answer first, then do the work.
  if (handled.has(event.id)) return // A retry of a delivery you've already handled.
  handled.add(event.id)
  handle(event).catch((error) => console.error(`${event.event} ${event.id} failed:`, error.message))
})

/** The signature is right (with the current secret, or the old one just after a roll) and recent. */
function verified(req) {
  const payload = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
  const timestamp = req.get("X-RelayDesk-Timestamp") ?? ""
  const hmac = crypto.createHmac("sha256", process.env.RELAYDESK_WEBHOOK_SECRET).update(`${timestamp}.`).update(payload)
  const expected = Buffer.from("sha256=" + hmac.digest("hex"))
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300
  return fresh && [req.get("X-RelayDesk-Signature"), req.get("X-RelayDesk-Signature-Previous")].some((signature) => {
    const received = Buffer.from(signature ?? "")
    return received.length === expected.length && crypto.timingSafeEqual(received, expected)
  })
}

async function handle({ event, data }) {
  if (event === "contact_created" && !data.identifier && data.email) await linkToAccount(data)
  if (event === "contact_updated" && data.identifier) copyToAccount(data)
}

/** Someone wrote in for the first time. If they have an account, give their profile your ID. */
async function linkToAccount(data) {
  const user = loadUsers().find((candidate) => candidate.email?.trim().toLowerCase() === data.email)
  if (!user) return
  // Trust the address only if they wrote from it: anyone can type an address into the website chat.
  const { channels } = await relaydesk(`/contacts/${data.contactId}`)
  if (!channels.some((channel) => channel.channel === "email" && channel.handle === data.email)) return
  try {
    await relaydesk(`/contacts/${data.contactId}`, { method: "PATCH", body: { identifier: user.id } })
    console.log(`Linked ${data.email} to account ${user.id}`)
  } catch (error) {
    // Another customer already has this ID. Leave the two for your team to merge.
    if (!(error instanceof RelayDeskError) || !error.fields.identifier) throw error
  }
}

/** A customer changed in RelayDesk. Copy the fields your team owns when they differ. */
function copyToAccount(data) {
  const users = loadUsers()
  const user = users.find((candidate) => candidate.id === data.identifier)
  if (!user) return
  const current = { phone: user.phone?.replace(/[^\d+]/g, "") || null, company: user.company?.trim() ?? "" }
  // `changed` lists every field that was sent, changed or not, so compare the values.
  const fields = FROM_RELAYDESK.filter((field) => data.changed.includes(field) && data[field] !== current[field])
  if (!fields.length) return
  for (const field of fields) user[field] = data[field]
  saveUsers(users)
  console.log(`Account ${user.id}: copied ${fields.join(", ")} from RelayDesk`)
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
# customer_webhooks.py
import hashlib
import hmac
import os
import re
import threading
import time

from flask import Flask, abort, request

from db import load_users, save_users
from relaydesk import RelayDeskError, relaydesk

# The fields your team may change in RelayDesk. For the rest, your database wins.
FROM_RELAYDESK = ("phone", "company")
SECRET = os.environ["RELAYDESK_WEBHOOK_SECRET"].encode()
handled = set()  # Delivery IDs already handled. Keep them in your database in production.

app = Flask(__name__)


@app.post("/webhooks/relaydesk")
def relaydesk_webhook():
    if not verified():
        abort(400)
    event = request.get_json()
    if event["id"] not in handled:  # Otherwise it's a retry of a delivery you've already handled.
        handled.add(event["id"])
        # Answer first, and do the work in the background.
        threading.Thread(target=handle, args=(event,)).start()
    return "", 200


def verified():
    """The signature is right (with the current secret, or the old one just after a roll) and recent."""
    payload = request.get_data()
    timestamp = request.headers.get("X-RelayDesk-Timestamp", "")
    expected = "sha256=" + hmac.new(SECRET, timestamp.encode() + b"." + payload, hashlib.sha256).hexdigest()
    signatures = [request.headers.get("X-RelayDesk-Signature", ""), request.headers.get("X-RelayDesk-Signature-Previous", "")]
    fresh = timestamp.isdigit() and abs(time.time() - int(timestamp)) < 300
    return fresh and any(hmac.compare_digest(signature.encode(), expected.encode()) for signature in signatures)


def handle(event):
    try:
        data = event["data"]
        if event["event"] == "contact_created" and not data["identifier"] and data["email"]:
            link_to_account(data)
        if event["event"] == "contact_updated" and data["identifier"]:
            copy_to_account(data)
    except Exception as error:
        app.logger.error("%s %s failed: %s", event["event"], event["id"], error)


def link_to_account(data):
    """Someone wrote in for the first time. If they have an account, give their profile your ID."""
    user = next((user for user in load_users() if (user.get("email") or "").strip().lower() == data["email"]), None)
    if not user:
        return
    # Trust the address only if they wrote from it: anyone can type an address into the website chat.
    channels = relaydesk(f"/contacts/{data['contactId']}")["channels"]
    if not any(channel["channel"] == "email" and channel["handle"] == data["email"] for channel in channels):
        return
    try:
        relaydesk(f"/contacts/{data['contactId']}", method="PATCH", body={"identifier": user["id"]})
        print(f"Linked {data['email']} to account {user['id']}", flush=True)
    except RelayDeskError as error:
        # Another customer already has this ID. Leave the two for your team to merge.
        if "identifier" not in error.fields:
            raise


def copy_to_account(data):
    """A customer changed in RelayDesk. Copy the fields your team owns when they differ."""
    users = load_users()
    user = next((user for user in users if user["id"] == data["identifier"]), None)
    if not user:
        return
    current = {"phone": re.sub(r"[^\d+]", "", user.get("phone") or "") or None, "company": (user.get("company") or "").strip()}
    # `changed` lists every field that was sent, changed or not, so compare the values.
    fields = [field for field in FROM_RELAYDESK if field in data["changed"] and data[field] != current[field]]
    if not fields:
        return
    for field in fields:
        user[field] = data[field]
    save_users(users)
    print(f"Account {user['id']}: copied {', '.join(fields)} from RelayDesk", flush=True)


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 3000)))
```

### Run it

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_WEBHOOK_SECRET="whsec_..."

node sync-customers.mjs        # or: python sync_customers.py
node customer-webhooks.mjs     # or: python customer_webhooks.py
```

Point the webhook at the handler's `/webhooks/relaydesk`. RelayDesk needs a public `https://` address, so while you build, use a tunnel to your computer.
:::

## Test it

Run the sync. With Amina already in RelayDesk from an earlier order, and Peter and Lucy new:

```text
Synced 3 accounts: 2 added, 0 linked, 1 updated, 0 unchanged, 0 skipped
```

Run it again straight away. Nothing has changed, so nothing is sent:

```text
Synced 3 accounts: 0 added, 0 linked, 0 updated, 3 unchanged, 0 skipped
```

Open Peter's profile in RelayDesk: **Customer ID** is 3307, and under **Custom fields** are his plan and `customerSince`, 2023.

Now try the other direction, with the webhook handler running:

- **Your team changes a detail.** In **Customers**, open Lucy, choose the pencil (**Edit customer**), add the phone number `+254 733 118 240` and choose **Save**. The handler prints `Account 2950: copied phone from RelayDesk`, and `users.json` has her new number. Run the sync again: still `3 unchanged`, since both sides agree.
- **An account holder writes in.** Add an account for `grace.wambui@example.com` to `users.json`, then send an email from that address to your support inbox (or use the [contact form recipe](/docs/cookbook/contact-form)). The handler prints `Linked grace.wambui@example.com to account …`, and her new profile has the account's ID.
- **A chat visitor types that address instead.** Nothing is linked: their profile's only channel is the website chat.

## Running it in production

- **Schedule the full sync.** Run it nightly, or hourly if your accounts change a lot, as a backstop for changes your app didn't sync on the spot. Sync single accounts as they change, in a background job rather than in the request that changed them.
- **Rate limits.** The full sync reads 100 customers per request and writes only what changed, so a steady state costs little. The first run, or one after a bulk change in your database, writes once per account: at 300 requests a minute per key, that's about 5,000 accounts in 17 minutes. The helper waits out `429` responses with `Retry-After`; give the sync a key of its own so it never slows down your other integrations.
- **Retries and duplicates.** RelayDesk retries a webhook that doesn't get a `2xx` within 10 seconds, for about two days, so the handler answers before doing any work, and remembers delivery IDs to skip repeats. Store those IDs in your database, not in memory, and keep them for a few days.
- **No loops.** Each side only writes when the other has something different, so the two directions settle instead of echoing. Updating a customer always sends `contact_updated`, even when nothing changed; that's why the handler compares values before saving, and the sync never sends unchanged fields.
- **Merges.** When your team merges two customers, `contact_updated` arrives with `changed: ["merged"]` and `mergedContactId`, the customer that no longer exists. The merged customer keeps its own ID, or takes the other's if it had none. If you store RelayDesk's customer IDs, point anything that used `mergedContactId` at `contactId`.
- **What doesn't send webhooks.** Customers added or changed by a [CSV import](/docs/customers/import-export) don't send `contact_created` or `contact_updated`, and neither do details RelayDesk fills in by itself, like a name taken from an email. The full sync catches those.
- **Erasing someone.** When an account is deleted in your app for privacy reasons, [delete the customer](/docs/api/contacts/delete) too. That removes their conversations, can't be undone, and sends no webhook.
- **Secrets.** Keep `RELAYDESK_API_KEY` and `RELAYDESK_WEBHOOK_SECRET` in your server's environment. Each webhook has its own signing secret; if you roll it and keep the old one for 24 hours, the handler accepts both meanwhile.

## Related

:::cards
- icon:users [Customers](/docs/customers): Profiles, custom fields, merging and blocking, in RelayDesk itself.
- icon:file-import [Import and export](/docs/customers/import-export): Load customers from a CSV file, and export them.
- icon:braces [Customers API](/docs/api/contacts): Every customer endpoint, field and error.
- icon:broadcast [Customer updated](/docs/webhooks/events/contact-updated): The event's fields, with an example.
:::
