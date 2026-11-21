/**
 * Hand-written code shown in the docs. It lives here, not in the pages, so the test suite can run
 * exactly what readers copy (see the docs tests).
 */

/* ───────── Website chat ───────── */

export const chatSnippet = (scriptUrl: string, key = "YOUR_WIDGET_KEY") => `<script src="${scriptUrl}" data-relaydesk="${key}" defer></script>`

export const gtmSnippet = (scriptUrl: string) => `<script>
  window.RelayDeskSettings = { token: "YOUR_WIDGET_KEY" };
</script>
<script src="${scriptUrl}" async></script>`

export const wordpressEnqueue = (scriptUrl: string) => `<?php
// In your (child) theme's functions.php, or a small plugin.
add_action('wp_enqueue_scripts', function () {
    wp_enqueue_script('relaydesk-chat', '${scriptUrl}', [], null, ['in_footer' => true, 'strategy' => 'defer']);
    wp_add_inline_script('relaydesk-chat', 'window.RelayDeskSettings = { token: "YOUR_WIDGET_KEY" };', 'before');
});`

export const nextAppRouter = (scriptUrl: string) => `import Script from "next/script"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="${scriptUrl}" data-relaydesk="YOUR_WIDGET_KEY" strategy="lazyOnload" />
      </body>
    </html>
  )
}`

export const nextPagesRouter = (scriptUrl: string) => `import type { AppProps } from "next/app"
import Script from "next/script"

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <Script src="${scriptUrl}" data-relaydesk="YOUR_WIDGET_KEY" strategy="lazyOnload" />
    </>
  )
}`

export const viteIndexHtml = (scriptUrl: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My shop</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
    <script src="${scriptUrl}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
  </body>
</html>`

export const nuxtConfig = (scriptUrl: string) => `export default defineNuxtConfig({
  app: {
    head: {
      script: [{ src: "${scriptUrl}", "data-relaydesk": "YOUR_WIDGET_KEY", defer: true, tagPosition: "bodyClose" }],
    },
  },
})`

/* ───────── JavaScript API ───────── */

export const settingsExample = (scriptUrl: string) => `<script>
  window.RelayDeskSettings = {
    // Optional: fills in the chat's name and email fields.
    user: { name: "Amina Hassan", email: "amina@example.com" },
    // Optional: hide the round button and open the chat from your own.
    hideLauncher: false,
  };
</script>
<script src="${scriptUrl}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>`

export const customLauncher = `<button type="button" id="chat-with-us">Chat with us</button>

<script>
  window.RelayDeskSettings = { hideLauncher: true };

  document.getElementById("chat-with-us").addEventListener("click", function () {
    // Calls made before the chat has loaded open it as soon as it's ready.
    if (window.RelayDesk) window.RelayDesk.open();
  });
</script>`

export const unreadBadge = `function showUnread(count) {
  const badge = document.querySelector("#help-badge")
  badge.textContent = count > 0 ? String(count) : ""
  badge.hidden = count === 0
}

function listen() {
  window.RelayDesk.on("unread", showUnread)
}

// window.RelayDesk exists once the script has run; relaydesk:ready fires when the chat is on screen.
if (window.RelayDesk) listen()
else window.addEventListener("relaydesk:ready", listen, { once: true })`

export const spaSignInOut = `// After someone signs in (the hash comes from your server, see Identity verification):
window.RelayDesk.identify({ id: user.id, name: user.name, email: user.email, hash: user.relaydeskHash })

// When they sign out: forget their chat on this browser, then start a fresh one for the next visitor.
window.RelayDesk.shutdown()
window.RelayDesk.boot()`

export const reactHook = `import { useEffect } from "react"

type ChatUser = { id: string; name: string; email: string; relaydeskHash: string }

declare global {
  interface Window {
    RelayDesk?: {
      identify(user: { id: string; name?: string; email?: string; hash: string }): void
      shutdown(): void
      boot(settings?: object): void
    }
  }
}

/** Keeps the chat in step with who's signed in to your app. */
export function useRelayDeskUser(user: ChatUser | null) {
  useEffect(() => {
    const sync = () => {
      if (user) window.RelayDesk?.identify({ id: user.id, name: user.name, email: user.email, hash: user.relaydeskHash })
    }
    if (window.RelayDesk) sync()
    else window.addEventListener("relaydesk:ready", sync, { once: true })
    return () => window.removeEventListener("relaydesk:ready", sync)
  }, [user])
}

/** Call this from your sign-out handler. */
export function resetRelayDesk() {
  window.RelayDesk?.shutdown()
  window.RelayDesk?.boot()
}`

/* ───────── Identity verification: the user hash ───────── */

export const identityHash = {
  node: `import crypto from "node:crypto"

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
export function relaydeskUserHash(userId) {
  return crypto.createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY).update(String(userId)).digest("hex")
}`,
  python: `import hashlib
import hmac
import os


def relaydesk_user_hash(user_id) -> str:
    """HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex."""
    key = os.environ["RELAYDESK_IDENTITY_KEY"].encode()
    return hmac.new(key, str(user_id).encode(), hashlib.sha256).hexdigest()`,
  php: `<?php

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
function relaydesk_user_hash(string|int $userId): string
{
    return hash_hmac('sha256', (string) $userId, getenv('RELAYDESK_IDENTITY_KEY'));
}`,
  ruby: `require "openssl"

# HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex.
def relaydesk_user_hash(user_id)
  OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RELAYDESK_IDENTITY_KEY"), user_id.to_s)
end`,
  go: `package relaydesk

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"os"
)

// UserHash is HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex.
func UserHash(userID string) string {
	mac := hmac.New(sha256.New, []byte(os.Getenv("RELAYDESK_IDENTITY_KEY")))
	mac.Write([]byte(userID))
	return hex.EncodeToString(mac.Sum(nil))
}`,
}

/** Server-rendered pages: print the signed-in user's details before the chat script. */
export const identityPage = (scriptUrl: string) => `<script>
  window.RelayDeskSettings = {
    user: {
      id: "4821",                  // your user ID, as a string
      name: "Amina Hassan",
      email: "amina@example.com",
      hash: "<%= relaydesk_user_hash(current_user.id) %>"  // made on your server
    }
  };
</script>
<script src="${scriptUrl}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>`

export const identityWordPress = (scriptUrl: string) => `<?php
// functions.php: load the chat, and vouch for whoever is signed in to WordPress.
// Put RELAYDESK_IDENTITY_KEY in wp-config.php: define('RELAYDESK_IDENTITY_KEY', '...');
add_action('wp_enqueue_scripts', function () {
    $settings = ['token' => 'YOUR_WIDGET_KEY'];
    $user = wp_get_current_user();
    if ($user->exists()) {
        $settings['user'] = [
            'id' => (string) $user->ID,
            'name' => $user->display_name,
            'email' => $user->user_email,
            'hash' => hash_hmac('sha256', (string) $user->ID, RELAYDESK_IDENTITY_KEY),
        ];
    }
    wp_enqueue_script('relaydesk-chat', '${scriptUrl}', [], null, ['in_footer' => true, 'strategy' => 'defer']);
    wp_add_inline_script('relaydesk-chat', 'window.RelayDeskSettings = ' . wp_json_encode($settings) . ';', 'before');
});`

/* ───────── Webhooks: verifying signatures ───────── */

export const webhookVerify = {
  express: `import crypto from "node:crypto"
import express from "express"

const app = express()
const secret = process.env.RELAYDESK_WEBHOOK_SECRET

// Verify the raw bytes: parsing the JSON and serialising it again can change them.
app.post("/webhooks/relaydesk", express.raw({ type: "application/json" }), (req, res) => {
  const payload = req.body ?? Buffer.alloc(0) // the raw bytes, exactly as sent
  const timestamp = req.get("X-RelayDesk-Timestamp") ?? ""
  // Just after the secret is rolled, the old secret's signature comes in a second header.
  const signatures = [req.get("X-RelayDesk-Signature"), req.get("X-RelayDesk-Signature-Previous")].filter(Boolean)
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", secret).update(\`\${timestamp}.\`).update(payload).digest("hex"))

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

app.listen(process.env.PORT ?? 3000)`,
  nextjs: `// app/api/webhooks/relaydesk/route.ts
import crypto from "node:crypto"

export async function POST(request: Request) {
  const payload = await request.text()
  const timestamp = request.headers.get("x-relaydesk-timestamp") ?? ""
  // Just after the secret is rolled, the old secret's signature comes in a second header.
  const signatures = [request.headers.get("x-relaydesk-signature"), request.headers.get("x-relaydesk-signature-previous")].filter((value): value is string => Boolean(value))
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", process.env.RELAYDESK_WEBHOOK_SECRET!).update(\`\${timestamp}.\${payload}\`).digest("hex"))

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
}`,
  flask: `import hashlib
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
    return "", 200`,
  php: `<?php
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
http_response_code(200);`,
  rails: `# app/controllers/relaydesk_webhooks_controller.rb
class RelaydeskWebhooksController < ActionController::API
  def create
    payload = request.raw_post
    timestamp = request.headers["X-RelayDesk-Timestamp"].to_s
    # Just after the secret is rolled, the old secret's signature comes in a second header.
    signatures = [request.headers["X-RelayDesk-Signature"], request.headers["X-RelayDesk-Signature-Previous"]].compact
    expected = "sha256=" + OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RELAYDESK_WEBHOOK_SECRET"), "#{timestamp}.#{payload}")

    fresh = timestamp.match?(/\\A\\d+\\z/) && (Time.now.to_i - timestamp.to_i).abs < 300
    return head(:bad_request) unless fresh && signatures.any? { |signature| OpenSSL.secure_compare(signature, expected) }

    event = JSON.parse(payload)
    # Skip event["id"] if you've handled it before: retries reuse the same ID.
    Rails.logger.info("RelayDesk #{event["event"]}")
    head :ok
  end
end`,
  go: `package main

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
		ID    string          \`json:"id"\`
		Event string          \`json:"event"\`
		Data  json.RawMessage \`json:"data"\`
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
}`,
}

/* ───────── REST API: retries ───────── */

export const retryHelper = `// Retries rate-limited and temporary failures, reusing one Idempotency-Key so a POST happens once.
export async function relaydesk(path, { method = "GET", body } = {}) {
  const idempotencyKey = method === "POST" ? crypto.randomUUID() : undefined
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(\`\${process.env.RELAYDESK_API_URL}\${path}\`, {
      method,
      headers: {
        Authorization: \`Bearer \${process.env.RELAYDESK_API_KEY}\`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const retryable = response.status === 429 || response.status === 409 || response.status >= 500
    if (!retryable || attempt === 5) {
      const data = await response.json()
      if (!response.ok) throw new Error(\`\${data.code}: \${data.error} (request \${data.requestId})\`)
      return data
    }
    // Wait as long as Retry-After says, or back off: 1s, 2s, 4s, 8s.
    const seconds = Number(response.headers.get("Retry-After")) || 2 ** (attempt - 1)
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
  }
}`

/* ───────── REST API: pagination ───────── */

export const pageThroughNode = `// Every customer, 100 at a time.
async function allCustomers() {
  const customers = []
  for (let page = 1; ; page++) {
    const response = await fetch(\`\${process.env.RELAYDESK_API_URL}/contacts?sort=newest&pageSize=100&page=\${page}\`, {
      headers: { Authorization: \`Bearer \${process.env.RELAYDESK_API_KEY}\` },
    })
    const data = await response.json()
    if (!response.ok) throw new Error(\`\${data.code}: \${data.error} (request \${data.requestId})\`)
    customers.push(...data.items)
    if (page * data.pageSize >= data.total || data.items.length === 0) return customers
  }
}

console.log((await allCustomers()).length)`

export const pageThroughPython = `import os

import requests

API = os.environ["RELAYDESK_API_URL"]
HEADERS = {"Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}"}


def all_customers():
    """Every customer, 100 at a time."""
    page = 1
    while True:
        response = requests.get(f"{API}/contacts", params={"sort": "newest", "pageSize": 100, "page": page}, headers=HEADERS, timeout=30)
        response.raise_for_status()
        data = response.json()
        yield from data["items"]
        if page * data["pageSize"] >= data["total"] or not data["items"]:
            return
        page += 1


print(sum(1 for _ in all_customers()))`

export const messagesBackwards = `// A conversation's whole history, newest batch first, oldest message first in the result.
async function wholeConversation(id) {
  let before = null
  let messages = []
  do {
    const query = new URLSearchParams({ limit: "200", ...(before ? { before } : {}) })
    const response = await fetch(\`\${process.env.RELAYDESK_API_URL}/conversations/\${id}/messages?\${query}\`, {
      headers: { Authorization: \`Bearer \${process.env.RELAYDESK_API_KEY}\` },
    })
    const data = await response.json()
    if (!response.ok) throw new Error(\`\${data.code}: \${data.error} (request \${data.requestId})\`)
    messages = [...data.items, ...messages]
    before = data.hasMore ? data.items[0].id : null
  } while (before)
  return messages
}

console.log((await wholeConversation(process.argv[2] ?? "1")).length)`
