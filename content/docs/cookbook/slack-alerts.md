---
title: Post urgent and VIP conversations to Slack
sidebarTitle: Slack alerts
description: Post a message to a Slack channel when a conversation becomes urgent or comes from a VIP customer, with who it's from, what they said and a link that opens it in RelayDesk.
keywords: slack, incoming webhook, alert, notification, urgent, vip, priority, label, conversation_created, conversation_updated, block kit
---

At Mlima Coffee, a café whose order didn't arrive before opening can't wait for someone to notice it in the queue. This recipe posts to a Slack channel the moment a conversation is **urgent** or carries the **vip** label, whoever or whatever made it so: a teammate, an [automation rule](/docs/automation/rules) or the API. The post says who wrote, quotes their latest message, and links straight to the conversation in RelayDesk:

```text
Urgent conversation from Amina Hassan (amina@example.com)
> Our 8am delivery hasn't arrived and we open in 20 minutes. Can someone call me?
Website chat · Open #82 in RelayDesk
```

Each conversation is posted once, however many times it changes.

## How it works

Your server receives two [webhook events](/docs/webhooks/events): [`conversation_created`](/docs/webhooks/events/conversation-created) for new conversations, and [`conversation_updated`](/docs/webhooks/events/conversation-updated) when one changes. For either, it fetches the conversation and posts to Slack if the priority is **Urgent** or the labels include **vip**.

Listening to both matters. Rules run a moment after a conversation is created, so when `conversation_created` arrives, a rule like "Message text contains *urgent*, set priority to **Urgent**" may not have acted yet. Its change comes a moment later as `conversation_updated`, with `priority` in `changes`. Label changes always come in a `conversation_updated` of their own, with `changes: ["labels"]`.

## What you need

- A Slack incoming webhook URL. In Slack's app settings, create an app (or open yours), choose **Incoming Webhooks**, switch on **Activate Incoming Webhooks**, choose **Add New Webhook to Workspace**, pick the channel and choose **Authorize**. Copy the URL, which starts with `https://hooks.slack.com/services/`. See Slack's guide to [incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks).
- A webhook in RelayDesk, in **Settings → API & webhooks**, subscribed to **Conversation created** and **Conversation updated**, and its signing secret. See [Webhooks](/docs/webhooks).
- An API key that can read conversations: **Custom**, with **Read** for **Conversations**.
- A label called **vip** in **Settings → Labels**, if you want VIP alerts.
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

The handler checks the [signature](/docs/webhooks/signatures) on the raw body and answers `200` straight away, before it calls RelayDesk or Slack: RelayDesk waits 10 seconds for an answer, and [retries](/docs/webhooks#retries) a delivery that doesn't get one. Then it decides whether to post:

- It ignores updates that can't make a conversation urgent or VIP, like a change of assignee, without calling the API.
- It reads the current state with [Get a conversation](/docs/api/conversations/get), rather than trusting the order events arrive in.
- It finds the **vip** label's ID with [Get the workspace](/docs/api/workspace/get), and keeps it for five minutes.
- It remembers which conversations it has posted, and checks again just before posting, since two updates to one conversation can be handled at the same moment.
- Customer text goes into Slack with `&`, `<` and `>` escaped, which Slack reads as markup otherwise.

```js title="JavaScript"
// slack-alerts.mjs
import crypto from "node:crypto"

import express from "express"

import { relaydesk } from "./relaydesk.mjs"

const INBOX_URL = "{{BASE_URL}}/inbox"
const CHANNELS = { widget: "Website chat", email: "Email", whatsapp: "WhatsApp", messenger: "Messenger", instagram: "Instagram" }
// Kept in memory to keep the example short. In production, keep both in your database.
const handled = new Set() // Delivery IDs already handled.
const alerted = new Set() // Conversations already posted to Slack.

const app = express()

app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), (req, res) => {
  if (!verified(req)) return res.status(400).send("Invalid signature")
  const event = JSON.parse(req.body)
  res.sendStatus(200) // Answer first, then do the work.
  if (handled.has(event.id)) return // A retry of a delivery you've already handled.
  handled.add(event.id)
  alertIfNeeded(event).catch((error) => console.error(`${event.event} ${event.id} failed:`, error.message))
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

async function alertIfNeeded({ event, data }) {
  // A new conversation, or a change that can make one urgent or VIP.
  const mayMatter = event === "conversation_created" || (event === "conversation_updated" && data.changes.some((change) => change === "priority" || change === "labels"))
  if (!mayMatter || alerted.has(data.conversationId)) return

  const [conversation, vip] = await Promise.all([relaydesk(`/conversations/${data.conversationId}`), vipLabelId()])
  const reasons = [conversation.priority === "urgent" && "Urgent", conversation.labelIds.includes(vip) && "VIP"].filter(Boolean)
  // Check again: another delivery for this conversation may have posted while this one waited.
  if (!reasons.length || alerted.has(conversation.id)) return
  alerted.add(conversation.id)
  try {
    await postToSlack(slackMessage(conversation, reasons))
    console.log(`Posted #${conversation.number} to Slack (${reasons.join(", ")})`)
  } catch (error) {
    alerted.delete(conversation.id) // So the next change to it can try again.
    throw error
  }
}

// The vip label's ID. Labels rarely change, so it's kept for five minutes.
let vipLabel = { id: null, fetchedAt: 0 }
async function vipLabelId() {
  if (Date.now() - vipLabel.fetchedAt > 5 * 60_000) {
    const { labels } = await relaydesk("")
    vipLabel = { id: labels.find((label) => label.name.toLowerCase() === "vip")?.id ?? null, fetchedAt: Date.now() }
  }
  return vipLabel.id
}

// Slack reads &, < and > as markup, so they're escaped in anything a customer wrote.
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

function slackMessage(conversation, reasons) {
  const { contact, number } = conversation
  const from = escape(contact.name) + (contact.email ? ` (${escape(contact.email)})` : "")
  return {
    text: `${reasons.join(" · ")}: #${number} from ${escape(contact.name)}`, // What notifications show.
    blocks: [
      { type: "section", text: { type: "mrkdwn", text: `*${reasons.join(" · ")}* conversation from ${from}\n>${escape(conversation.lastMessagePreview)}` } },
      { type: "context", elements: [{ type: "mrkdwn", text: `${CHANNELS[conversation.channel]} · <${INBOX_URL}?c=${number}|Open #${number} in RelayDesk>` }] },
    ],
  }
}

async function postToSlack(message) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(process.env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return
    // Slack takes about one message a second, and answers 429 with Retry-After beyond that.
    const temporary = response.status === 429 || response.status >= 500
    if (!temporary || attempt === 3) throw new Error(`Slack answered ${response.status}: ${await response.text()}`)
    await new Promise((resolve) => setTimeout(resolve, (Number(response.headers.get("Retry-After")) || attempt) * 1000))
  }
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
# slack_alerts.py
import hashlib
import hmac
import os
import threading
import time

import requests
from flask import Flask, abort, request

from relaydesk import relaydesk

INBOX_URL = "{{BASE_URL}}/inbox"
CHANNELS = {"widget": "Website chat", "email": "Email", "whatsapp": "WhatsApp", "messenger": "Messenger", "instagram": "Instagram"}
SECRET = os.environ["RELAYDESK_WEBHOOK_SECRET"].encode()
# Kept in memory to keep the example short. In production, keep both in your database.
handled = set()  # Delivery IDs already handled.
alerted = set()  # Conversations already posted to Slack.
lock = threading.Lock()
vip_label = {"id": None, "fetched_at": 0}

app = Flask(__name__)


@app.post("/webhooks/relaydesk")
def relaydesk_webhook():
    if not verified():
        abort(400)
    event = request.get_json()
    with lock:
        first_time = event["id"] not in handled  # Otherwise it's a retry you've already handled.
        handled.add(event["id"])
    if first_time:
        # Answer first, and do the work in the background.
        threading.Thread(target=alert_if_needed, args=(event,)).start()
    return "", 200


def verified():
    """The signature is right (with the current secret, or the old one just after a roll) and recent."""
    payload = request.get_data()
    timestamp = request.headers.get("X-RelayDesk-Timestamp", "")
    expected = "sha256=" + hmac.new(SECRET, timestamp.encode() + b"." + payload, hashlib.sha256).hexdigest()
    signatures = [request.headers.get("X-RelayDesk-Signature", ""), request.headers.get("X-RelayDesk-Signature-Previous", "")]
    fresh = timestamp.isdigit() and abs(time.time() - int(timestamp)) < 300
    return fresh and any(hmac.compare_digest(signature.encode(), expected.encode()) for signature in signatures)


def alert_if_needed(event):
    try:
        data = event["data"]
        # A new conversation, or a change that can make one urgent or VIP.
        may_matter = event["event"] == "conversation_created" or (
            event["event"] == "conversation_updated" and {"priority", "labels"} & set(data["changes"])
        )
        if not may_matter or data["conversationId"] in alerted:
            return
        conversation = relaydesk(f"/conversations/{data['conversationId']}")
        vip = vip_label_id()
        reasons = [reason for reason, applies in (("Urgent", conversation["priority"] == "urgent"), ("VIP", vip in conversation["labelIds"])) if applies]
        with lock:
            # Check again: another delivery for this conversation may have posted while this one waited.
            if not reasons or conversation["id"] in alerted:
                return
            alerted.add(conversation["id"])
        try:
            post_to_slack(slack_message(conversation, reasons))
            print(f"Posted #{conversation['number']} to Slack ({', '.join(reasons)})", flush=True)
        except Exception:
            alerted.discard(conversation["id"])  # So the next change to it can try again.
            raise
    except Exception as error:
        app.logger.error("%s %s failed: %s", event["event"], event["id"], error)


def vip_label_id():
    """The vip label's ID. Labels rarely change, so it's kept for five minutes."""
    if time.time() - vip_label["fetched_at"] > 300:
        labels = relaydesk("")["labels"]
        vip_label["id"] = next((label["id"] for label in labels if label["name"].lower() == "vip"), None)
        vip_label["fetched_at"] = time.time()
    return vip_label["id"]


def escape(text):
    """Slack reads &, < and > as markup, so they're escaped in anything a customer wrote."""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def slack_message(conversation, reasons):
    contact, number = conversation["contact"], conversation["number"]
    sender = escape(contact["name"]) + (f" ({escape(contact['email'])})" if contact["email"] else "")
    return {
        "text": f"{' · '.join(reasons)}: #{number} from {escape(contact['name'])}",  # What notifications show.
        "blocks": [
            {"type": "section", "text": {"type": "mrkdwn", "text": f"*{' · '.join(reasons)}* conversation from {sender}\n>{escape(conversation['lastMessagePreview'])}"}},
            {"type": "context", "elements": [{"type": "mrkdwn", "text": f"{CHANNELS[conversation['channel']]} · <{INBOX_URL}?c={number}|Open #{number} in RelayDesk>"}]},
        ],
    }


def post_to_slack(message):
    for attempt in range(1, 4):
        response = requests.post(os.environ["SLACK_WEBHOOK_URL"], json=message, timeout=10)
        if response.ok:
            return
        # Slack takes about one message a second, and answers 429 with Retry-After beyond that.
        temporary = response.status_code == 429 or response.status_code >= 500
        if not temporary or attempt == 3:
            raise RuntimeError(f"Slack answered {response.status_code}: {response.text}")
        time.sleep(int(response.headers.get("Retry-After") or attempt))


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 3000)))
```

### Run it

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_WEBHOOK_SECRET="whsec_..."
export SLACK_WEBHOOK_URL="https://hooks.slack.com/services/..."

node slack-alerts.mjs
# or: python slack_alerts.py
```

Put the handler at a public `https://` address and point the RelayDesk webhook at its `/webhooks/relaydesk`. While you build, a [tunnel](/docs/webhooks#testing-locally) to your computer does the job.
:::

## Test it

You can try it without touching your Slack channel. This stand-in prints whatever it's sent and answers `ok`, like Slack:

```js title="slack-stand-in.mjs"
import http from "node:http"

http
  .createServer(async (req, res) => {
    let body = ""
    for await (const chunk of req) body += chunk
    console.log(JSON.stringify(JSON.parse(body), null, 2))
    res.end("ok")
  })
  .listen(4000)
```

Run it with `node slack-stand-in.mjs`, and start the handler with `SLACK_WEBHOOK_URL=http://localhost:4000`. Then:

1. In **Settings → API & webhooks**, choose **Send test** next to the webhook. RelayDesk shows it was delivered, and nothing is posted: a `ping` isn't a conversation.
2. Start a chat on your website and send a message. Nothing is posted yet, since the conversation has no priority.
3. In RelayDesk, open the conversation and set its **Priority** to **Urgent**. The handler prints `Posted #82 to Slack (Urgent)`, and the stand-in prints what Slack would get:

```json
{
  "text": "Urgent: #82 from Amina Hassan",
  "blocks": [
    {
      "type": "section",
      "text": {
        "type": "mrkdwn",
        "text": "*Urgent* conversation from Amina Hassan (amina@example.com)\n>Our 8am delivery hasn't arrived and we open in 20 minutes. Can someone call me?"
      }
    },
    {
      "type": "context",
      "elements": [
        {
          "type": "mrkdwn",
          "text": "Website chat · <{{BASE_URL}}/inbox?c=82|Open #82 in RelayDesk>"
        }
      ]
    }
  ]
}
```

4. Add the **vip** label to the same conversation. Nothing new is posted: it's already been posted once.

## Running it in production

- **Remember what you've posted.** The two sets in the example live in memory, so a restart forgets them, and two copies of the handler behind a load balancer don't share them. Keep posted conversation IDs in your database with a unique constraint, and insert before posting: whichever copy inserts first posts.
- **Duplicates and order.** A delivery can arrive twice, and a retried one can arrive after a newer one. The handler skips delivery IDs it has seen, and reads the conversation's current state instead of trusting the event, so neither causes a wrong or second post. See [Duplicates and order](/docs/webhooks#duplicates-and-order).
- **When Slack fails.** The handler tries Slack three times. If all three fail, it forgets that it posted, so the conversation's next change tries again; for alerts you can't afford to lose, put them on a queue that retries for longer.
- **Rate limits.** Slack accepts about one message a second per webhook, with short bursts allowed, and answers `429` with `Retry-After` beyond that. On the RelayDesk side, each event that might matter costs one request (two when the label ID is refreshed), far below the 300 a minute a key allows.
- **Secrets.** The Slack webhook URL is a secret: anyone who has it can post to your channel, and Slack revokes URLs it finds published. Keep it in your server's environment with `RELAYDESK_API_KEY` and `RELAYDESK_WEBHOOK_SECRET`, never in your code.
- **Privacy.** Alerts copy your customers' names, email addresses and the start of their messages into Slack. Post to a private channel, or leave out the preview and email address and let people open the link to read more.
- **Who can open the link.** It opens the conversation for anyone signed in to RelayDesk who can work in its inbox. Teammates without access to that inbox see **Can't open #82** instead.

## Related

:::cards
- icon:crown [Route VIP customers](/docs/cookbook/vip-routing): Set the priority, team and labels from a customer's own fields, which can then trigger this alert.
- icon:route [Automation rules](/docs/automation/rules): Set priority and labels from message text, channel or customer, without code.
- icon:broadcast [Conversation updated](/docs/webhooks/events/conversation-updated): The event's fields, and what does and doesn't send it.
- icon:signature [Verify signatures](/docs/webhooks/signatures): How signing works, with a request to test your code against.
:::
