---
title: Route VIP customers by their custom fields
sidebarTitle: VIP routing
description: When a conversation starts, look up the customer, and if your own data says they're a VIP, raise the priority, move it to the right team and label it, before your automation rules run.
keywords: vip, routing, wholesale, custom attributes, custom fields, priority, team, labels, conversation_created, automation, triage
---

Mlima Coffee's wholesale customers, the cafés, offices and hotels it supplies every week, are its most valuable accounts, and their questions go to the **Wholesale** team. The plan each customer is on lives in Mlima's own database, and reaches RelayDesk as a custom field, `plan`, on the customer's profile (see [Keep customers in sync](/docs/cookbook/sync-customers)).

[Automation rules](/docs/automation/rules) can match a customer's name, email address or phone number, but not their custom fields. This recipe fills that gap with a webhook. When a conversation starts, it looks up the customer, and if their `plan` is `wholesale`, it [updates the conversation](/docs/api/conversations/update) in one call:

- **Priority:** High.
- **Team:** Wholesale. If nobody is assigned yet and [auto-assignment](/docs/inbox/assignment) is on, it then picks someone from that team.
- **Labels:** adds **vip**, keeping any the conversation already has. If you use the [Slack alerts](/docs/cookbook/slack-alerts) recipe, that label posts the conversation to Slack too.

## Before your rules run

RelayDesk delivers `conversation_created` before it runs your automation rules for the new conversation, and waits for your endpoint's answer first, for up to 10 seconds. So unlike most webhook handlers, this one does its work and *then* answers:

- Your rules see the conversation as the handler left it. A rule such as *Labels is vip, then Apply SLA policy **Wholesale accounts*** matches on the label the handler added a moment earlier.
- Nothing undoes anything. A rule's **Add labels** keeps the labels already there, and the handler's own label list is read just before it's written, with no rule able to change it in between.

The work is three quick requests, well inside those 10 seconds. If one fails, the handler answers `500` and RelayDesk [retries the delivery](/docs/webhooks#retries). Updating a conversation to values it already has changes nothing, so a retry after a partial success is harmless.

## What you need

- A webhook in **Settings → API & webhooks**, subscribed to **Conversation created**, and its signing secret.
- An API key that can read customers and change conversations: **Custom**, with **Read** for **Customers** and **Read & write** for **Conversations**.
- The team, in **Settings → Teams**, and the label, in **Settings → Labels**.
- Your customers' plan in a custom field. The [sync recipe](/docs/cookbook/sync-customers) puts it there; your team can also add it by hand under **Custom fields** when editing a customer.
- Node.js 18 or later with Express (`npm install express`), or Python 3.9 or later with Flask and Requests (`pip install flask requests`).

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

### Write the webhook handler

For each new conversation, the handler fetches the customer with [Get a customer](/docs/api/contacts/get) and the conversation with [Get a conversation](/docs/api/conversations/get), at the same time. It leaves a conversation alone when your team or the API started it (its `meta.outbound` is `true`, as for an [order update](/docs/cookbook/order-updates)), or when the customer isn't a VIP. Otherwise it sends one `PATCH` with the priority, the team's ID, and the labels: the conversation's current ones plus **vip**. The team's ID comes from [Get the workspace](/docs/api/workspace/get), kept for five minutes.

Change `isVip` (`is_vip` in Python) and `ROUTE` at the top to match your own data and teams.

```js title="JavaScript"
// vip-routing.mjs
import crypto from "node:crypto"

import express from "express"

import { relaydesk } from "./relaydesk.mjs"

// Who counts as a VIP, and where their conversations go.
const isVip = (customer) => customer.customAttributes.plan === "wholesale"
const ROUTE = { priority: "high", team: "Wholesale", label: "vip" }

const app = express()

app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), async (req, res) => {
  if (!verified(req)) return res.status(400).send("Invalid signature")
  const event = JSON.parse(req.body)
  try {
    // Finish before answering: RelayDesk runs your rules for a new conversation after this answer.
    if (event.event === "conversation_created") await route(event.data)
    res.sendStatus(200)
  } catch (error) {
    // Answering 500 makes RelayDesk try this delivery again.
    console.error(`${event.event} ${event.id} failed:`, error.message)
    res.sendStatus(500)
  }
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

async function route({ conversationId, contactId }) {
  const [{ contact }, conversation] = await Promise.all([relaydesk(`/contacts/${contactId}`), relaydesk(`/conversations/${conversationId}`)])
  // Leave alone conversations your team or the API started, and everyone who isn't a VIP.
  if (conversation.meta.outbound || !isVip(contact)) return
  await relaydesk(`/conversations/${conversationId}`, {
    method: "PATCH",
    // `labels` replaces the conversation's labels, so it keeps the ones already there.
    body: { priority: ROUTE.priority, teamId: await teamId(ROUTE.team), labels: [...conversation.labelIds, ROUTE.label] },
  })
  console.log(`#${conversation.number} from ${contact.name}: ${ROUTE.priority} priority, ${ROUTE.team} team, ${ROUTE.label} label`)
}

// Team IDs rarely change, so they're kept for five minutes.
let teams = { list: [], fetchedAt: 0 }
async function teamId(name) {
  if (Date.now() - teams.fetchedAt > 5 * 60_000) teams = { list: (await relaydesk("")).teams, fetchedAt: Date.now() }
  const team = teams.list.find((candidate) => candidate.name === name)
  if (!team) throw new Error(`There's no team called ${name} in Settings → Teams`)
  return team.id
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
# vip_routing.py
import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

from relaydesk import relaydesk

# Who counts as a VIP, and where their conversations go.
def is_vip(customer):
    return customer["customAttributes"].get("plan") == "wholesale"


ROUTE = {"priority": "high", "team": "Wholesale", "label": "vip"}
SECRET = os.environ["RELAYDESK_WEBHOOK_SECRET"].encode()
teams = {"list": [], "fetched_at": 0}

app = Flask(__name__)


@app.post("/webhooks/relaydesk")
def relaydesk_webhook():
    if not verified():
        abort(400)
    event = request.get_json()
    try:
        # Finish before answering: RelayDesk runs your rules for a new conversation after this answer.
        if event["event"] == "conversation_created":
            route(event["data"])
    except Exception as error:
        # Answering 500 makes RelayDesk try this delivery again.
        app.logger.error("%s %s failed: %s", event["event"], event["id"], error)
        return "", 500
    return "", 200


def verified():
    """The signature is right (with the current secret, or the old one just after a roll) and recent."""
    payload = request.get_data()
    timestamp = request.headers.get("X-RelayDesk-Timestamp", "")
    expected = "sha256=" + hmac.new(SECRET, timestamp.encode() + b"." + payload, hashlib.sha256).hexdigest()
    signatures = [request.headers.get("X-RelayDesk-Signature", ""), request.headers.get("X-RelayDesk-Signature-Previous", "")]
    fresh = timestamp.isdigit() and abs(time.time() - int(timestamp)) < 300
    return fresh and any(hmac.compare_digest(signature.encode(), expected.encode()) for signature in signatures)


def route(data):
    contact = relaydesk(f"/contacts/{data['contactId']}")["contact"]
    conversation = relaydesk(f"/conversations/{data['conversationId']}")
    # Leave alone conversations your team or the API started, and everyone who isn't a VIP.
    if conversation["meta"].get("outbound") or not is_vip(contact):
        return
    relaydesk(
        f"/conversations/{data['conversationId']}",
        method="PATCH",
        # `labels` replaces the conversation's labels, so it keeps the ones already there.
        body={"priority": ROUTE["priority"], "teamId": team_id(ROUTE["team"]), "labels": [*conversation["labelIds"], ROUTE["label"]]},
    )
    print(f"#{conversation['number']} from {contact['name']}: {ROUTE['priority']} priority, {ROUTE['team']} team, {ROUTE['label']} label", flush=True)


def team_id(name):
    """Team IDs rarely change, so they're kept for five minutes."""
    if time.time() - teams["fetched_at"] > 300:
        teams.update({"list": relaydesk("")["teams"], "fetched_at": time.time()})
    team = next((team for team in teams["list"] if team["name"] == name), None)
    if not team:
        raise RuntimeError(f"There's no team called {name} in Settings → Teams")
    return team["id"]


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 3000)))
```

The label is sent by name, which [Update a conversation](/docs/api/conversations/update) accepts alongside IDs, in any case. It has to exist already: an unknown name gets `400 validation_failed`, and nothing in the update is applied.

### Run it

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_WEBHOOK_SECRET="whsec_..."

node vip-routing.mjs
# or: python vip_routing.py
```

Point the webhook at the handler's `/webhooks/relaydesk`, at a public `https://` address. While you build, a [tunnel](/docs/webhooks#testing-locally) to your computer does the job.
:::

## Test it

Make sure a customer has the field. In **Customers**, open Moses Kariuki of Baobab Café, choose the pencil (**Edit customer**), add a custom field `plan` with the value `wholesale`, and save. Or with the API:

```bash
curl -X PATCH "{{API_URL}}/contacts/$CONTACT_ID" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"customAttributes": {"plan": "wholesale"}}'
```

That replaces all of the customer's custom fields, so include any others they have.

Then have Moses write in: an email from his address, or a message from your [contact form](/docs/cookbook/contact-form). The handler prints:

```text
#99 from Moses Kariuki: high priority, Wholesale team, vip label
```

In RelayDesk, the conversation has **High** priority, the **Wholesale** team and the **vip** label. Here, the workspace also has a rule called *Wholesale SLA*: when a conversation is created and *Labels is vip*, apply the **Wholesale accounts** SLA policy. [List messages](/docs/api/messages/list) shows the handler's changes, made by the API key (called *Cookbook recipes*), and then the rule, which matched on the label the handler had just added:

```bash
curl -s "{{API_URL}}/conversations/99/messages" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY" \
  | jq -r '.items[] | "\(.type): \(.body)"'
```

```text
incoming: Can we add 5 kg of Mlima Espresso to Friday's delivery?
activity: Cookbook recipes set the priority to High
activity: Cookbook recipes moved this to the Wholesale team
activity: Cookbook recipes added label vip
activity: Automation “Wholesale SLA” applied an SLA policy
```

A customer whose `plan` is anything else, or who has none, gets no changes and no lines.

## Running it in production

- **Retries and duplicates.** A delivery that fails or times out is retried for up to about two days, and a delivery can arrive twice. Both are safe here: a second run sends the same values, which change nothing. After an outage, open the webhook's **Deliveries**, choose **Not delivered** and **Resend** what was missed.
- **The 10-second budget.** The handler makes three requests, usually in well under a second. If RelayDesk is slow to answer, or the helper is waiting out a `429`, RelayDesk stops waiting after 10 seconds, counts a failure, and runs your rules without the handler's changes. The handler carries on and its `PATCH` still lands; the retry then finds nothing left to do.
- **Rate limits.** Each new conversation costs two requests, three for a VIP, plus one every five minutes for the team list. At 300 requests a minute per key, that's 100 new conversations a minute even if every one is a VIP. Give the handler its own key, so a busy day can't slow your other integrations.
- **Customers RelayDesk doesn't know yet.** A first-time website visitor has no custom fields, so their first conversation isn't routed. Signed-in customers with [identity verification](/docs/chat/identity-verification), and anyone writing from an email address or phone number on their profile, are matched to the profile that has your fields.
- **Who ends up with it.** Auto-assignment runs as a conversation arrives, before the webhook. If it already gave the conversation to someone outside the team, they keep it. To choose the person yourself, add `assigneeId` to the update, for example the account manager named in the customer's custom fields. They need to be able to work in the conversation's inbox.
- **Changing the rules later.** The handler only acts when a conversation starts. A customer who becomes a VIP halfway through a conversation is routed from their next one.
- **Secrets.** Keep `RELAYDESK_API_KEY` and `RELAYDESK_WEBHOOK_SECRET` in your server's environment, never in your code.

## Related

:::cards
- icon:refresh [Keep customers in sync](/docs/cookbook/sync-customers): Put your plans and other fields on every customer's profile.
- icon:brand-slack [Slack alerts](/docs/cookbook/slack-alerts): Post VIP and urgent conversations to a Slack channel.
- icon:route [Automation rules](/docs/automation/rules): What rules can match and do, and when they run.
- icon:users-group [Teams](/docs/workspace/team): Group teammates, and how a conversation's team affects assignment.
:::
