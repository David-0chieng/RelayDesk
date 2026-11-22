---
title: Follow up on low satisfaction ratings
sidebarTitle: Low ratings
description: When a customer rates a conversation 1 or 2 out of 5, reopen it, raise its priority, label it and give it to your team lead, with a note saying what the customer said.
keywords: csat, satisfaction, survey, rating, low rating, bad rating, csat_submitted, reopen, escalate, team lead, internal note
---

A customer who rates a conversation 1 out of 5 is telling you something went wrong, and the conversation is already resolved, so nobody is looking at it. At Mlima Coffee, every low rating goes back to Wanjiru Kamau, the customer experience lead, the moment it arrives. This recipe does that with the [`csat_submitted`](/docs/webhooks/events/csat-submitted) webhook. For a rating of 2 or less, it:

1. Adds an internal note with the rating and the customer's comment, like *Amina Hassan rated this 1 out of 5. Reopened for Wanjiru Kamau to follow up. "The beans arrived stale and nobody called me back."*
2. Reopens the conversation, sets its priority to **High**, assigns it to Wanjiru and adds the **low-rating** label.

Wanjiru gets the usual notification that a conversation was assigned to her, and the label puts every low rating in one list in the inbox.

## When ratings arrive

With **Send a survey when a conversation is resolved** on, in **Settings → General → Satisfaction surveys** (it's on unless you've turned it off), RelayDesk asks the customer for a rating a little after a conversation is resolved, if your team replied in it. Website chat shows the question in the chat; other channels get a short message with a link to the survey page. Each conversation is surveyed once, so resolving it again later doesn't ask again. See [Satisfaction](/docs/insights/satisfaction).

On the survey page, a customer can change their answer for 14 days after the survey was sent, and every answer sends `csat_submitted` again. The handler below follows up once per conversation: if the conversation already has the **low-rating** label, a new answer changes nothing.

## What you need

- A webhook in **Settings → API & webhooks**, subscribed to **Rating submitted**, and its signing secret.
- An API key that can change conversations: **Custom**, with **Read & write** for **Conversations**.
- A label called **low-rating**, made in **Settings → Labels**.
- The team lead's email address in RelayDesk. They need to be able to work in every inbox ratings can come from; admins always can.
- Node.js 18 or later with Express (`npm install express`), or Python 3.9 or later with Flask and Requests (`pip install flask requests`).

## Build it

:::steps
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

### Write the webhook handler

Unlike the [Slack alerts](/docs/cookbook/slack-alerts) handler, this one does its work *before* it answers. Low ratings are rare and the work is four quick requests, well inside the 10 seconds RelayDesk waits for an answer. In return, when something fails, the handler answers `500` and RelayDesk [retries the delivery](/docs/webhooks#retries) for you, a minute later and then for up to about two days. Two things make those retries safe:

- The note's Idempotency-Key is made from the delivery's ID, which stays the same on every retry, so the note is added once.
- Reopening, assigning and labeling set values rather than adding to them, so doing them twice changes nothing.

```js title="JavaScript"
// low-ratings.mjs
import crypto from "node:crypto"

import express from "express"

import { relaydesk } from "./relaydesk.mjs"

const LOW = 2 // Ratings of 2 or less, out of 5, get a follow-up.
const LABEL = "low-rating"

const app = express()

app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), async (req, res) => {
  if (!verified(req)) return res.status(400).send("Invalid signature")
  const event = JSON.parse(req.body)
  try {
    if (event.event === "csat_submitted" && event.data.rating <= LOW) await followUp(event)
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

/** Reopens a badly rated conversation for the team lead, with a note saying why. */
async function followUp({ id: deliveryId, data }) {
  const [conversation, workspace] = await Promise.all([relaydesk(`/conversations/${data.conversationId}`), relaydesk("")])
  const label = workspace.labels.find((candidate) => candidate.name === LABEL)
  if (!label) throw new Error(`Create the ${LABEL} label in Settings → Labels`)
  // A changed answer sends the event again. Follow up once.
  if (conversation.labelIds.includes(label.id)) return
  const lead = workspace.teammates.find((teammate) => teammate.email === process.env.TEAM_LEAD_EMAIL)
  if (!lead) throw new Error(`No teammate has the email address ${process.env.TEAM_LEAD_EMAIL}`)

  const note = `${conversation.contact.name} rated this ${data.rating} out of 5. Reopened for ${lead.name} to follow up.`
  await relaydesk(`/conversations/${conversation.id}/messages`, {
    method: "POST",
    body: { body: data.comment ? `${note}\n\n"${data.comment}"` : note, private: true },
    idempotencyKey: `low-rating-note-${deliveryId}`, // The same on every retry of this delivery.
  })
  await relaydesk(`/conversations/${conversation.id}`, {
    method: "PATCH",
    body: { status: "open", priority: "high", assigneeId: lead.id, labels: [...conversation.labelIds, label.id] },
  })
  console.log(`#${conversation.number} was rated ${data.rating}: reopened for ${lead.name}`)
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
# low_ratings.py
import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

from relaydesk import relaydesk

LOW = 2  # Ratings of 2 or less, out of 5, get a follow-up.
LABEL = "low-rating"
SECRET = os.environ["RELAYDESK_WEBHOOK_SECRET"].encode()

app = Flask(__name__)


@app.post("/webhooks/relaydesk")
def relaydesk_webhook():
    if not verified():
        abort(400)
    event = request.get_json()
    try:
        if event["event"] == "csat_submitted" and event["data"]["rating"] <= LOW:
            follow_up(event)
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


def follow_up(event):
    """Reopens a badly rated conversation for the team lead, with a note saying why."""
    data = event["data"]
    conversation = relaydesk(f"/conversations/{data['conversationId']}")
    workspace = relaydesk("")
    label = next((candidate for candidate in workspace["labels"] if candidate["name"] == LABEL), None)
    if not label:
        raise RuntimeError(f"Create the {LABEL} label in Settings → Labels")
    # A changed answer sends the event again. Follow up once.
    if label["id"] in conversation["labelIds"]:
        return
    lead = next((teammate for teammate in workspace["teammates"] if teammate["email"] == os.environ["TEAM_LEAD_EMAIL"]), None)
    if not lead:
        raise RuntimeError(f"No teammate has the email address {os.environ['TEAM_LEAD_EMAIL']}")

    note = f"{conversation['contact']['name']} rated this {data['rating']} out of 5. Reopened for {lead['name']} to follow up."
    relaydesk(
        f"/conversations/{conversation['id']}/messages",
        method="POST",
        body={"body": f'{note}\n\n"{data["comment"]}"' if data["comment"] else note, "private": True},
        idempotency_key=f"low-rating-note-{event['id']}",  # The same on every retry of this delivery.
    )
    relaydesk(
        f"/conversations/{conversation['id']}",
        method="PATCH",
        body={"status": "open", "priority": "high", "assigneeId": lead["id"], "labels": [*conversation["labelIds"], label["id"]]},
    )
    print(f"#{conversation['number']} was rated {data['rating']}: reopened for {lead['name']}", flush=True)


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 3000)))
```

The `labels` list replaces the conversation's labels, so the handler sends the ones it already has plus **low-rating**. [Update a conversation](/docs/api/conversations/update) takes label IDs or names.

### Run it

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_WEBHOOK_SECRET="whsec_..."
export TEAM_LEAD_EMAIL="wanjiru@mlimacoffee.example"

node low-ratings.mjs
# or: python low_ratings.py
```

Point the webhook at the handler's `/webhooks/relaydesk`, at a public `https://` address. While you build, a [tunnel](/docs/webhooks#testing-locally) to your computer does the job.
:::

## Test it

1. Start a chat on your website and send a message, as a customer would.
2. In RelayDesk, reply to it, then resolve it. About 20 seconds later, the chat asks for a rating.
3. In the chat, choose **Terrible**, write a comment and choose **Send feedback**.

The handler prints `#91 was rated 1: reopened for Wanjiru Kamau`. In RelayDesk, the conversation is back in **Open** with **High** priority, assigned to Wanjiru and labeled **low-rating**. [List messages](/docs/api/messages/list) shows the note, then a line for each change, made by your API key (here, one called *Cookbook recipes*). Wanjiru replied before resolving, so she already had the conversation, and there's no line for assigning it:

```bash
curl -s "{{API_URL}}/conversations/91/messages" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY" \
  | jq -r '.items[] | "\(.type): \(.body)"'
```

```text
incoming: Hi, my order arrived two days late and the beans taste stale.
outgoing: I'm sorry, Amina. I've asked the roastery to send a fresh bag today.
activity: Wanjiru Kamau self-assigned this conversation
activity: Wanjiru Kamau resolved this conversation
outgoing: How would you rate the help you got today?
note: Amina Hassan rated this 1 out of 5. Reopened for Wanjiru Kamau to follow up.

"The beans arrived stale and nobody called me back."
activity: Cookbook recipes reopened this conversation
activity: Cookbook recipes set the priority to High
activity: Cookbook recipes added label low-rating
```

To see what happens when the same rating comes again, open the webhook's **Deliveries** in **Settings → API & webhooks** and choose **Resend** on that delivery. The handler answers `200` and changes nothing, since the conversation already has the label. A rating of **Okay** (3) or better is left alone.

## Running it in production

- **Retries.** If the lead's address is wrong, the label is missing or RelayDesk can't be reached, the handler answers `500`, logs why, and RelayDesk tries again a minute later, then on its [retry schedule](/docs/webhooks#retries). Fix the problem, then choose **Resend** in the webhook's **Deliveries** to run it again straight away.
- **Duplicates.** A delivery can arrive twice. The label check makes the second one do nothing, and the note's Idempotency-Key covers the case where the first try added the note and failed before the label was set.
- **Two quick answers.** A customer who changes their rating within a second or two sends two deliveries with different IDs, and both may get past the label check before either sets it, leaving two notes. If that matters to you, keep a record of conversations you've followed up, with a unique constraint, and check it first.
- **Timeouts.** RelayDesk waits 10 seconds for an answer. The four requests here take well under a second, but the helper waits out a `429` for as long as `Retry-After` says. If that pushes past 10 seconds, RelayDesk counts a failure and retries later, and the retry finds the work done.
- **Who it goes to.** Assigning to someone who can't work in the conversation's inbox fails with `400 bad_request`, so make the lead an admin or a member of every inbox. To hand follow-ups to a team rather than one person, send `teamId` instead of `assigneeId`, plus `"assigneeId": null` if the conversation should leave the teammate who had it.
- **Secrets.** Keep `RELAYDESK_API_KEY` and `RELAYDESK_WEBHOOK_SECRET` in your server's environment, and give this integration a key of its own, with conversations only.

## Related

:::cards
- icon:mood-smile [Satisfaction](/docs/insights/satisfaction): How surveys are sent, answered and reported.
- icon:broadcast [Rating submitted](/docs/webhooks/events/csat-submitted): The event's fields, with an example.
- icon:messages [Update a conversation](/docs/api/conversations/update): Status, priority, assignee, team and labels in one call.
- icon:message-reply [Reply or add a note](/docs/api/messages/create): Notes, replies and mentions from the API.
:::
