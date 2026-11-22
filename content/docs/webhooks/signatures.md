---
title: Verify signatures
description: Anyone who finds your webhook URL can send it a request. The signature proves a request came from RelayDesk, wasn't changed on the way, and isn't an old one being replayed.
keywords: hmac, sha256, signature, verify, signing secret, whsec_, timestamp, replay, x-relaydesk-signature, express, next.js, flask, php, rails, go
---

## How signing works {#how-signing-works}

For every attempt, RelayDesk takes the Unix time in `X-RelayDesk-Timestamp`, a dot, and the request body exactly as sent, and computes an HMAC-SHA256 of that with your webhook's signing secret as the key. The result goes in `X-RelayDesk-Signature` as `sha256=` and 64 hex characters.

```text
signed text = timestamp + "." + raw body
signature   = "sha256=" + hex(HMAC-SHA256(key: signing secret, message: signed text))
```

The key is the whole secret, `whsec_` included. `X-RelayDesk-Signature` always holds exactly one signature, made with the webhook's current secret. For a while after you [roll the secret](#rolling-the-secret), a second header, `X-RelayDesk-Signature-Previous`, holds the same signature made with the old one.

## Verifying a request {#verifying}

:::steps
### Read the raw body

Before any JSON parsing. Frameworks that parse JSON for you, like Express's `express.json()`, hand you an object, and turning it back into text rarely gives the same bytes. Get the body as a string or a buffer instead.

### Compute the expected signature

HMAC-SHA256 of `timestamp + "." + body`, keyed with the signing secret, as hex, with `sha256=` in front.

### Compare it with the signatures we sent

That's `X-RelayDesk-Signature` and, when it's there, `X-RelayDesk-Signature-Previous`. Checking both means your endpoint keeps working whether it has the new secret or the old one. Compare with a constant-time function, not `==`, so the time a comparison takes gives nothing away. One match is enough.

### Check the timestamp

Reject requests more than 5 minutes old (or from the future), so a recorded request can't be replayed later. Retries are signed again with a new timestamp, so they pass.
:::

If any check fails, answer `400` and do nothing else. RelayDesk retries a delivery that didn't get a `2xx`, which is what you want if the problem was a missing secret on your side.

## Examples {#examples}

Complete endpoints. Each reads the secret from `RELAYDESK_WEBHOOK_SECRET`, answers `400` to anything that doesn't check out, and `2xx` otherwise.

```js title="Express"
import crypto from "node:crypto"
import express from "express"

const app = express()
const secret = process.env.RELAYDESK_WEBHOOK_SECRET

// Verify the raw bytes: parsing the JSON and serializing it again can change them.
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

```ts title="Next.js"
// app/api/webhooks/relaydesk/route.ts
import crypto from "node:crypto"

export async function POST(request: Request) {
  const payload = await request.text()
  const timestamp = request.headers.get("x-relaydesk-timestamp") ?? ""
  // Just after the secret is rolled, the old secret's signature comes in a second header.
  const signatures = [request.headers.get("x-relaydesk-signature"), request.headers.get("x-relaydesk-signature-previous")].filter((value): value is string => Boolean(value))
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", process.env.RELAYDESK_WEBHOOK_SECRET!).update(`${timestamp}.${payload}`).digest("hex"))

  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) < 300
  const valid = signatures.some((signature) => {
    const received = Buffer.from(signature)
    return received.length === expected.length && crypto.timingSafeEqual(received, expected)
  })
  if (!fresh || !valid) return new Response("Invalid signature", { status: 400 })

  const event = JSON.parse(payload)
  // Skip event.id if you've handled it before: retries reuse the same ID.
  console.log(event.event, event.data)
  return new Response(null, { status: 204 })
}
```

```python title="Flask"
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

```ruby title="Rails"
# app/controllers/relaydesk_webhooks_controller.rb
class RelaydeskWebhooksController < ActionController::API
  def create
    payload = request.raw_post
    timestamp = request.headers["X-RelayDesk-Timestamp"].to_s
    # Just after the secret is rolled, the old secret's signature comes in a second header.
    signatures = [request.headers["X-RelayDesk-Signature"], request.headers["X-RelayDesk-Signature-Previous"]].compact
    expected = "sha256=" + OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RELAYDESK_WEBHOOK_SECRET"), "#{timestamp}.#{payload}")

    fresh = timestamp.match?(/\A\d+\z/) && (Time.now.to_i - timestamp.to_i).abs < 300
    return head(:bad_request) unless fresh && signatures.any? { |signature| OpenSSL.secure_compare(signature, expected) }

    event = JSON.parse(payload)
    # Skip event["id"] if you've handled it before: retries reuse the same ID.
    Rails.logger.info("RelayDesk #{event["event"]}")
    head :ok
  end
end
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

## Test your code {#test-values}

Your verification code should accept this request. Change one character of the body, and it should refuse it.

| | Value |
| --- | --- |
| Secret | `whsec_test_9Xq2LmT4vB8nR1cZ6yH3` |
| `X-RelayDesk-Timestamp` | `1795249179` |
| `X-RelayDesk-Signature` | `sha256=b060389135b5504edb1d83eab584b625611447edd3e14c687aaffe4837f848dc` |

```json title="Body (one line, exactly as sent)"
{"id":"d1f3b5a7-9c2e-4b6d-8f0a-3e5c7b9d1f24","event":"ping","workspaceId":"906ca0ae-89f3-4f24-b8e7-a6d443487b9f","createdAt":"2026-11-21T08:19:39.210Z","data":{"message":"This is a test event from RelayDesk settings."}}
```

The timestamp is in the past, so switch the age check off while you try it, or you'll (rightly) get a `400`.

## Rolling the secret {#rolling-the-secret}

When an admin rolls a webhook's signing secret with **Keep accepting the old secret for 24 hours** turned on, every delivery for the next 24 hours has two signatures: `X-RelayDesk-Signature` with the new secret and `X-RelayDesk-Signature-Previous` with the old one. The examples above accept either, so an endpoint that still has the old secret keeps working until you deploy the new one. After 24 hours, only the new secret's signature is sent. See [Rolling the signing secret](/docs/webhooks#rolling-the-secret).

## Common mistakes {#common-mistakes}

| Symptom | Likely cause |
| --- | --- |
| Every signature fails | The body was parsed and serialized again before checking. Use the raw body. |
| Every signature fails | The wrong secret: each webhook has its own, and rolling changes it. Roll the secret to get one you can copy, since a secret can't be shown again. |
| Signatures fail after a roll | The code still has the old secret and only checks `X-RelayDesk-Signature`. Check `X-RelayDesk-Signature-Previous` too, or deploy the new secret. |
| Valid requests rejected as too old | Your server's clock is wrong. Sync it with NTP. |
| Some events processed twice | A retry of a delivery you'd already handled. Skip IDs you've seen; see [duplicates](/docs/webhooks#duplicates-and-order). |

> [!CAUTION]
> Never skip verification because the URL is secret. URLs end up in logs, browser histories and screenshots; the signing secret doesn't.
