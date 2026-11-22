---
title: Quickstart
description: Put chat on your website, make your first API call and receive your first webhook. Each part takes a few minutes, in any order.
keywords: getting started, setup, first steps, install
---

## Put chat on your website {#add-chat}

Every workspace starts with a **Website chat** inbox, and it comes with a snippet that already has your key in it.

:::steps
### Copy your snippet

In RelayDesk, open **Settings → Inboxes → Website chat**. The card at the top, **Add the chat to your website**, has a line like this one. Copy it from there, since yours has your key instead of `YOUR_WIDGET_KEY`.

```html
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

### Paste it before `</body>` on every page

Most sites have one place for code that goes on every page, often called a footer or "custom code" setting. There are exact steps for [WordPress](/docs/chat/platforms/wordpress), [Shopify](/docs/chat/platforms/shopify), [Webflow](/docs/chat/platforms/webflow), [Wix](/docs/chat/platforms/wix) and [the rest](/docs/chat/install).

### Say hello

Reload your site and a round chat button appears in the corner. Send a message: it shows up in your RelayDesk inbox straight away, and your reply goes back to the chat window.
:::

## Make your first API call {#first-api-call}

::::steps
### Create an API key

Go to **Settings → API & webhooks** and choose **New key**. Name it after what will use it, pick what it may do, and copy the key when it's shown. It starts with `rdk_` and is shown only once.

### Keep it in an environment variable

Every example in these docs reads the key from `RELAYDESK_API_KEY`, so it never ends up in your code.

```bash
export RELAYDESK_API_KEY="rdk_..."
```

### List your open conversations

:::request conversations.list
:::

You get back a page of conversations: `items`, plus `total`, `page` and `pageSize`. From here, try [replying to one](/docs/api/messages/create) or [assigning it](/docs/api/conversations/update), or open any endpoint in the reference and choose **Try it** to send a real request from your browser.
::::

> [!CAUTION]
> An API key can read and change your customers' conversations. Keep it on your server: never put one in a web page, a mobile app or a public repository. The website chat doesn't need one.

## Receive your first webhook {#first-webhook}

:::steps
### Write a small endpoint

It checks the signature on the raw body, then logs the event. Pick your language:

```js title="JavaScript"
import crypto from "node:crypto"
import express from "express"

const app = express()
const secret = process.env.RELAYDESK_WEBHOOK_SECRET

// Verify the raw bytes: parsing the JSON and serialising it again can change them.
app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), (req, res) => {
  const payload = req.body ?? Buffer.alloc(0) // the raw bytes, exactly as sent
  const timestamp = req.get("X-RelayDesk-Timestamp") ?? ""
  // Just after the secret is rolled, the old secret's signature comes in a second header.
  const signatures = [req.get("X-RelayDesk-Signature"), req.get("X-RelayDesk-Signature-Previous")].filter(Boolean)
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", secret).update(`${timestamp}.`).update(payload).digest("hex"))

  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300
  const valid = signatures.some((signature) => {
    const received = Buffer.from(signature)
    return received.length === expected.length && crypto.timingSafeEqual(received, expected)
  })
  if (!fresh || !valid) return res.status(400).send("Invalid signature")

  const event = JSON.parse(payload)
  res.sendStatus(200) // Answer first, then do the work.
  handleEvent(event)
})

function handleEvent(event) {
  // Skip event.id if you've handled it before: retries reuse the same ID.
  console.log(event.event, event.data)
}

app.listen(process.env.PORT ?? 3000)
```

```python title="Python"
import hashlib
import hmac
import os
import time

from flask import Flask, abort, request

app = Flask(__name__)
SECRET = os.environ["RELAYDESK_WEBHOOK_SECRET"].encode()


@app.post("/webhooks/relaydesk")
def relaydesk_webhook():
    payload = request.get_data()  # the raw bytes, exactly as sent
    timestamp = request.headers.get("X-RelayDesk-Timestamp", "")
    # Just after the secret is rolled, the old secret's signature comes in a second header.
    signatures = [request.headers.get("X-RelayDesk-Signature", ""), request.headers.get("X-RelayDesk-Signature-Previous", "")]
    expected = "sha256=" + hmac.new(SECRET, timestamp.encode() + b"." + payload, hashlib.sha256).hexdigest()

    fresh = timestamp.isdigit() and abs(time.time() - int(timestamp)) < 300
    if not fresh or not any(hmac.compare_digest(signature.encode(), expected.encode()) for signature in signatures):
        abort(400)

    event = request.get_json()
    # Skip event["id"] if you've handled it before: retries reuse the same ID.
    print(event["event"], event["data"])
    return "", 200
```

```php title="PHP"
<?php
// webhook.php
$payload = file_get_contents('php://input');
$timestamp = $_SERVER['HTTP_X_RELAYDESK_TIMESTAMP'] ?? '';
// Just after the secret is rolled, the old secret's signature comes in a second header.
$signatures = [$_SERVER['HTTP_X_RELAYDESK_SIGNATURE'] ?? '', $_SERVER['HTTP_X_RELAYDESK_SIGNATURE_PREVIOUS'] ?? ''];
$expected = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . $payload, getenv('RELAYDESK_WEBHOOK_SECRET'));

$fresh = ctype_digit($timestamp) && abs(time() - (int) $timestamp) < 300;
$valid = false;
foreach ($signatures as $signature) {
    $valid = $valid || hash_equals($expected, $signature);
}
if (!$fresh || !$valid) {
    http_response_code(400);
    exit('Invalid signature');
}

$event = json_decode($payload, true);
// Skip $event['id'] if you've handled it before: retries reuse the same ID.
error_log($event['event']);
http_response_code(200);
```

```go title="Go"
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"
)

func relaydeskWebhook(w http.ResponseWriter, r *http.Request) {
	payload, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		http.Error(w, "can't read the body", http.StatusBadRequest)
		return
	}
	timestamp := r.Header.Get("X-RelayDesk-Timestamp")
	mac := hmac.New(sha256.New, []byte(os.Getenv("RELAYDESK_WEBHOOK_SECRET")))
	mac.Write([]byte(timestamp + "."))
	mac.Write(payload)
	expected := "sha256=" + hex.EncodeToString(mac.Sum(nil))

	sent, err := strconv.ParseInt(timestamp, 10, 64)
	age := time.Now().Unix() - sent
	fresh := err == nil && age > -300 && age < 300
	valid := false
	// Just after the secret is rolled, the old secret's signature comes in a second header.
	for _, signature := range []string{r.Header.Get("X-RelayDesk-Signature"), r.Header.Get("X-RelayDesk-Signature-Previous")} {
		if hmac.Equal([]byte(signature), []byte(expected)) {
			valid = true
		}
	}
	if !fresh || !valid {
		http.Error(w, "invalid signature", http.StatusBadRequest)
		return
	}

	var event struct {
		ID    string          `json:"id"`
		Event string          `json:"event"`
		Data  json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(payload, &event); err != nil {
		http.Error(w, "bad JSON", http.StatusBadRequest)
		return
	}
	// Skip event.ID if you've handled it before: retries reuse the same ID.
	log.Println(event.Event, string(event.Data))
	w.WriteHeader(http.StatusOK)
}

func main() {
	http.HandleFunc("POST /webhooks/relaydesk", relaydeskWebhook)
	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
```

### Make it reachable

RelayDesk needs a public `https://` address. While you build, a tunnel such as ngrok or Cloudflare Tunnel gives your laptop one.

### Add the webhook

In **Settings → API & webhooks**, choose **New webhook**, paste your URL and pick the events you want. Save, and copy the signing secret (`whsec_…`) into `RELAYDESK_WEBHOOK_SECRET`.

### Send a test

Choose **Send test** next to the webhook. Your endpoint receives a `ping` event, and **Deliveries** shows what it answered.
:::

## Where to next

:::cards
- icon:id-badge-2 [Identity verification](/docs/chat/identity-verification): Signed-in customers keep their chat history on every device.
- icon:key [Authentication](/docs/api/authentication): Permissions, expiry, and rolling a key without downtime.
- icon:broadcast [Webhook events](/docs/webhooks/events): Every event, with an example payload.
- icon:chef-hat [Cookbook](/docs/cookbook): Complete recipes that combine the API and webhooks.
:::
