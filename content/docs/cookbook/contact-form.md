---
title: Turn a contact form into conversations
sidebarTitle: Contact form
description: Send each message from your website's contact form to RelayDesk, where it arrives as an email conversation your team answers like any other.
keywords: contact form, web form, enquiry form, direction incoming, express, flask, next.js, route handler, spam, honeypot, idempotency
---

Mlima Coffee's website has a contact form for order problems and wholesale enquiries. This recipe sends every submission to RelayDesk, where it arrives in the **Support email** inbox as if the customer had emailed you. Your team answers in RelayDesk, the reply goes to the address they typed, and anything they write back threads into the same conversation.

You'll build a small server with one page and one route. The route checks the form, turns away bots, and calls [Start a conversation](/docs/api/conversations/create) with `"direction": "incoming"`. Sending the same form twice, from a double click or a refresh, still makes one conversation.

## What you need

- An email inbox in RelayDesk. Incoming conversations can only go into an email inbox, because that's how your replies reach the customer. See [Email](/docs/channels/email) to connect one.
- An API key that can write conversations. In **Settings → API & webhooks**, choose **New key**, pick **Custom**, and give it **Read & write** for **Conversations** and **None** for **Customers**. See [Authentication](/docs/api/authentication).
- Node.js 18 or later with Express (`npm install express`), or Python 3.9 or later with Flask and Requests (`pip install flask requests`).

## Build it

::::steps
### Find your email inbox's ID

[Get the workspace](/docs/api/workspace/get) lists your inboxes:

:::request workspace.get
:::

Find the one with `"channel": "email"` in `inboxes`, and keep its `id` in the environment with your key:

```bash
export RELAYDESK_API_KEY="rdk_..."
export RELAYDESK_INBOX_ID="1d7a6a1e-..."
```

### Add the API helper

Every recipe in this cookbook calls the API through the same small function. It sends your key, waits when RelayDesk says you're [over the rate limit](/docs/api/rate-limits), and retries network errors and temporary failures. A `POST` keeps one [Idempotency-Key](/docs/api/idempotency) across its retries, so it can't happen twice.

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

### Write the form and its handler

One file serves the form at `/contact` and handles what it sends. Save it next to the helper.

```js title="JavaScript"
// contact-form.mjs
import crypto from "node:crypto"

import express from "express"

import { RelayDeskError, relaydesk } from "./relaydesk.mjs"

const TOPICS = { order: "A problem with an order", wholesale: "Wholesale for cafés and offices", other: "Something else" }
const FIELDS = ["name", "email", "topic", "order", "message", "website"]

const app = express()
app.use(express.urlencoded({ extended: false, limit: "100kb" }))

app.get("/contact", (req, res) => {
  res.send(page(req.query.sent ? "Thanks! We'll reply by email, usually within a few hours." : ""))
})

app.post("/contact", async (req, res) => {
  const form = Object.fromEntries(FIELDS.map((field) => [field, String(req.body[field] ?? "").trim()]))

  // People never see the "website" field, but bots fill in everything. Pretend it worked.
  if (form.website) return res.redirect(303, "/contact?sent=1")

  const problems = []
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) || form.email.length > 200) problems.push("Enter your email address, so we can reply.")
  if (!form.message) problems.push("Write your message.")
  if (form.message.length > 5000) problems.push("Keep your message under 5,000 characters.")
  if (form.name.length > 120) problems.push("Shorten your name to 120 characters or fewer.")
  if (problems.length) return res.status(400).send(page("", problems, form))

  const conversation = {
    direction: "incoming",
    inboxId: process.env.RELAYDESK_INBOX_ID,
    from: { email: form.email, ...(form.name ? { name: form.name } : {}) },
    subject: (TOPICS[form.topic] ?? TOPICS.other) + (form.order ? ` (order ${form.order.slice(0, 40)})` : ""),
    body: form.message,
  }
  // The same form sent twice makes the same key, so a double click creates one conversation.
  const idempotencyKey = "contact-" + crypto.createHash("sha256").update(JSON.stringify(conversation)).digest("hex")

  try {
    await relaydesk("/conversations", { method: "POST", body: conversation, idempotencyKey })
  } catch (error) {
    if (error instanceof RelayDeskError && error.fields.from) return res.status(400).send(page("", ["Check your email address."], form))
    console.error("RelayDesk didn't take the form:", error.message)
    return res.status(502).send(page("", ["Sorry, your message didn't go through. Try again in a minute."], form))
  }
  res.redirect(303, "/contact?sent=1")
})

const escape = (text = "") => String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

function page(notice, problems = [], form = {}) {
  const topics = Object.entries(TOPICS).map(([value, label]) => `<option value="${value}"${form.topic === value ? " selected" : ""}>${label}</option>`)
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Contact Mlima Coffee</title>
<h1>Contact us</h1>
${notice ? `<p>${escape(notice)}</p>` : ""}
${problems.map((problem) => `<p role="alert">${escape(problem)}</p>`).join("\n")}
<form method="post" action="/contact">
  <p><label>Name <input name="name" maxlength="120" value="${escape(form.name)}"></label></p>
  <p><label>Email <input name="email" type="email" required maxlength="200" value="${escape(form.email)}"></label></p>
  <p><label>Topic <select name="topic">${topics.join("")}</select></label></p>
  <p><label>Order number, if it's about an order <input name="order" maxlength="40" value="${escape(form.order)}"></label></p>
  <p><label>Message <textarea name="message" required maxlength="5000" rows="6">${escape(form.message)}</textarea></label></p>
  <p style="position:absolute;left:-10000px" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></p>
  <button>Send</button>
</form>
</html>`
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
# contact_form.py
import hashlib
import json
import os
import re
from html import escape

import requests
from flask import Flask, redirect, request

from relaydesk import RelayDeskError, relaydesk

TOPICS = {"order": "A problem with an order", "wholesale": "Wholesale for cafés and offices", "other": "Something else"}
FIELDS = ("name", "email", "topic", "order", "message", "website")
EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024


@app.get("/contact")
def contact_page():
    return page("Thanks! We'll reply by email, usually within a few hours." if request.args.get("sent") else "")


@app.post("/contact")
def contact():
    form = {field: request.form.get(field, "").strip() for field in FIELDS}

    # People never see the "website" field, but bots fill in everything. Pretend it worked.
    if form["website"]:
        return redirect("/contact?sent=1", 303)

    problems = []
    if not EMAIL.match(form["email"]) or len(form["email"]) > 200:
        problems.append("Enter your email address, so we can reply.")
    if not form["message"]:
        problems.append("Write your message.")
    if len(form["message"]) > 5000:
        problems.append("Keep your message under 5,000 characters.")
    if len(form["name"]) > 120:
        problems.append("Shorten your name to 120 characters or fewer.")
    if problems:
        return page("", problems, form), 400

    conversation = {
        "direction": "incoming",
        "inboxId": os.environ["RELAYDESK_INBOX_ID"],
        "from": {"email": form["email"], **({"name": form["name"]} if form["name"] else {})},
        "subject": TOPICS.get(form["topic"], TOPICS["other"]) + (f" (order {form['order'][:40]})" if form["order"] else ""),
        "body": form["message"],
    }
    # The same form sent twice makes the same key, so a double click creates one conversation.
    idempotency_key = "contact-" + hashlib.sha256(json.dumps(conversation, sort_keys=True).encode()).hexdigest()

    try:
        relaydesk("/conversations", method="POST", body=conversation, idempotency_key=idempotency_key)
    except RelayDeskError as error:
        if "from" in error.fields:
            return page("", ["Check your email address."], form), 400
        app.logger.error("RelayDesk didn't take the form: %s", error)
        return page("", ["Sorry, your message didn't go through. Try again in a minute."], form), 502
    except requests.RequestException as error:  # The network failed five times in a row.
        app.logger.error("RelayDesk didn't take the form: %s", error)
        return page("", ["Sorry, your message didn't go through. Try again in a minute."], form), 502
    return redirect("/contact?sent=1", 303)


def page(notice, problems=(), form=None):
    form = form or {}
    value = lambda field: escape(form.get(field, ""))
    topics = "".join(f'<option value="{key}"{" selected" if form.get("topic") == key else ""}>{label}</option>' for key, label in TOPICS.items())
    alerts = "\n".join(f'<p role="alert">{escape(problem)}</p>' for problem in problems)
    return f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Contact Mlima Coffee</title>
<h1>Contact us</h1>
{f"<p>{escape(notice)}</p>" if notice else ""}
{alerts}
<form method="post" action="/contact">
  <p><label>Name <input name="name" maxlength="120" value="{value("name")}"></label></p>
  <p><label>Email <input name="email" type="email" required maxlength="200" value="{value("email")}"></label></p>
  <p><label>Topic <select name="topic">{topics}</select></label></p>
  <p><label>Order number, if it's about an order <input name="order" maxlength="40" value="{value("order")}"></label></p>
  <p><label>Message <textarea name="message" required maxlength="5000" rows="6">{value("message")}</textarea></label></p>
  <p style="position:absolute;left:-10000px" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></p>
  <button>Send</button>
</form>
</html>"""


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 3000)))
```

A few things about the handler:

- **The hidden field is a honeypot.** It sits off screen and is skipped by keyboards and screen readers, so people leave it empty. Bots that fill in every field get the thank-you page, and nothing reaches RelayDesk.
- **The checks are stricter than the API's limits.** RelayDesk accepts an email address of up to 200 characters, a name of up to 120, a subject of up to 250 and a message of up to 50,000. When something needs fixing, the form keeps what the person typed.
- **The topic and order number go in the subject**, like "A problem with an order (order KE-1042)", so your team can tell conversations apart in the list before opening one.
- **The Idempotency-Key is a hash of the conversation.** The same person sending the same words again within 24 hours gets the first response back instead of a second conversation. A different message makes a different key.

### Run it

```bash
node contact-form.mjs
# or: python contact_form.py
```

Open `http://localhost:3000/contact`, fill in the form and send it.
::::

## What happens in RelayDesk

The message arrives as a new conversation in your email inbox, from the address the person typed, with the subject you built. RelayDesk treats it like a new email:

- The customer is found by their email address, or added if they're new. `from.name` is only used for new customers.
- Every submission starts a new conversation, even if the customer already has an open one.
- Auto-assignment, notifications and your [automation rules](/docs/automation/rules) apply. If your greeting or away message is on, it goes to the customer by email.
- Your team's replies are emailed to the customer from the inbox's address. When they answer that email, it lands in the same conversation.

If you've subscribed to them, you also get the `contact_created` (for a new customer), `message_created` and `conversation_created` [webhooks](/docs/webhooks).

## On Next.js

With the App Router, the handler is a [route handler](https://nextjs.org/docs/app/api-reference/file-conventions/route). Point your form's `action` at `/api/contact` and give it the same fields as the page above. This version calls the API once instead of going through the helper: if RelayDesk can't be reached, the person sees an error and sends the form again, and the same content makes the same key, so that retry is safe too.

```ts title="Next.js"
// app/api/contact/route.ts
import { createHash } from "node:crypto"

const TOPICS: Record<string, string> = { order: "A problem with an order", wholesale: "Wholesale for cafés and offices", other: "Something else" }

export async function POST(request: Request) {
  const form = await request.formData()
  const field = (name: string) => String(form.get(name) ?? "").trim()
  const back = (query: string) => Response.redirect(new URL(`/contact?${query}`, request.url), 303)

  // People never see the "website" field, but bots fill in everything. Pretend it worked.
  if (field("website")) return back("sent=1")
  const email = field("email")
  const message = field("message")
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 || !message || message.length > 5000) return back("error=invalid")

  const order = field("order").slice(0, 40)
  const name = field("name").slice(0, 120)
  const body = JSON.stringify({
    direction: "incoming",
    inboxId: process.env.RELAYDESK_INBOX_ID,
    from: { email, ...(name ? { name } : {}) },
    subject: (TOPICS[field("topic")] ?? TOPICS.other) + (order ? ` (order ${order})` : ""),
    body: message,
  })
  const response = await fetch("{{API_URL}}/conversations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}`,
      "Content-Type": "application/json",
      // The same form sent twice makes the same key, so a double click creates one conversation.
      "Idempotency-Key": "contact-" + createHash("sha256").update(body).digest("hex"),
    },
    body,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null)

  if (!response?.ok) {
    console.error("RelayDesk didn't take the form:", response?.status, await response?.text())
    return back(response?.status === 400 ? "error=invalid" : "error=unavailable")
  }
  return back("sent=1")
}
```

On the `/contact` page, read `sent` and `error` from `searchParams` to show the thank-you note or the problem.

## Test it

Send a submission from the command line, as a browser would:

```bash
curl -i http://localhost:3000/contact \
  --data-urlencode "name=Moses Kariuki" \
  --data-urlencode "email=moses@baobabcafe.example" \
  --data-urlencode "topic=wholesale" \
  --data-urlencode "message=Hello, do you sell 5 kg bags to cafés? We have three branches."
```

You get `303 See Other` with `Location: /contact?sent=1`, and the conversation is in your email inbox. To check from the command line, [search](/docs/api/conversations/list) for the address (`jq` picks out a few fields):

```bash
curl -s "{{API_URL}}/conversations?q=moses@baobabcafe.example" \
  -H "Authorization: Bearer $RELAYDESK_API_KEY" \
  | jq '{total, items: [.items[] | {number, subject, channel, from: .contact.email}]}'
```

```json
{
  "total": 1,
  "items": [
    {
      "number": 11,
      "subject": "Wholesale for cafés and offices",
      "channel": "email",
      "from": "moses@baobabcafe.example"
    }
  ]
}
```

Then try the edge cases:

- Run the first `curl` again. `total` stays at 1: the second request was answered with the first one's response.
- Add `--data-urlencode "website=https://spam.example"`. You still get the redirect, and nothing new appears in RelayDesk.
- Send `email=moses@baobabcafe`, without a domain ending. You get `400` and the form again, with "Enter your email address, so we can reply."

## Running it in production

- **Spam.** The honeypot stops simple bots, not determined ones. Limit how many forms one IP address can send in an hour, and add a CAPTCHA if spam still gets through. Stop it before it reaches RelayDesk: otherwise your greeting or away message is emailed to whatever address a bot typed. For one persistent sender, open their customer profile and choose **Block customer** in **Edit customer**. Their messages are still kept, but arrive resolved and notify nobody.
- **Retries.** The helper makes five attempts, waiting 1, 2, 4 and 8 seconds in between, which covers a short outage. For a form that must never lose a message, save each submission in your own database first, and send it from a background job that retries until RelayDesk accepts it, with the same Idempotency-Key each time.
- **Idempotency.** RelayDesk keeps the first response to each key for 24 hours. A key is tied to its request body byte for byte, so build the body the same way on every retry. The hash in the handler takes care of that.
- **Rate limits.** Each key can make 300 requests a minute, and the form uses one per submission. You'd only get near the limit if a bot flooded you, which the per-IP limit prevents. Give the form its own key, so a flood can't slow down your other integrations.
- **Secrets.** Keep `RELAYDESK_API_KEY` in your server's environment or a secrets manager. The browser never talks to RelayDesk directly: the API doesn't allow it, and a key in a web page is a key anyone can copy.
- **Privacy.** Say on the form that messages go to your support team, and link to your privacy notice. To erase someone, [Delete a customer](/docs/api/contacts/delete) removes them along with their conversations.

## Related

:::cards
- icon:mail [Email](/docs/channels/email): Connect the inbox your form's conversations arrive in and replies are sent from.
- icon:messages [Start a conversation](/docs/api/conversations/create): Every field of an incoming or outgoing conversation, and the errors.
- icon:repeat-once [Idempotent requests](/docs/api/idempotency): How keys are stored, replayed and released.
- icon:route [Automation rules](/docs/automation/rules): Label, prioritize and assign form messages the moment they arrive.
:::
