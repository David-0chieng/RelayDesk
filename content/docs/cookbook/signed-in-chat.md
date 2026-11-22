---
title: Chat with signed-in customers
sidebarTitle: Signed-in chat
description: Let customers who are signed in to your site chat as themselves. Their history follows them to any device, they skip the name and email form, and nobody can chat as them by typing their email.
keywords: identity verification, signed in, logged in, user hash, hmac, RELAYDESK_IDENTITY_KEY, express, flask, sessions, sign out, wholesale portal
---

Mlima Coffee runs a wholesale site where cafés sign in to reorder beans. When Amina from Kahawa Roasters opens the chat there, she shouldn't have to type her name and email, and the conversation she started on her laptop should be waiting on her phone. And nobody else should be able to read her orders by typing `amina@example.com` into the chat.

This recipe builds a small site with a sign-in, in Express and in Flask. While someone is signed in, the server signs their account ID with the inbox's identity key and hands it to the chat, which is [identity verification](/docs/chat/identity-verification). When they sign out, the next person at that computer starts a fresh guest chat.

## What you need

- A **Website chat** inbox. Every workspace starts with one.
- Node.js 18 or later with Express (`npm install express`), or Python 3.9 or later with Flask (`pip install flask`).
- Nothing from the REST API: this recipe doesn't need an API key.

## Build it

:::steps
### Turn on identity verification

Go to **Settings → Inboxes → Website chat**. In **Identity verification**, switch on **Verify signed-in visitors**, and copy the **Identity key** that appears.

On the same page, the **Add the chat to your website** card has the chat's snippet. Copy the value of its `data-relaydesk` attribute: that's the inbox's widget key, which is public.

```bash
export RELAYDESK_IDENTITY_KEY="..."   # secret: only your server may have it
export RELAYDESK_WIDGET_KEY="..."     # public: it's in every page's HTML
export SESSION_SECRET="$(openssl rand -hex 32)"
```

`SESSION_SECRET` signs the sample's own sign-in cookie. Your site already has a sign-in, so you won't need it there.

### Write the site

Three parts of this app are about RelayDesk, and the rest stands in for your own site:

- `relaydeskUserHash()` signs the account ID: HMAC-SHA256 with the identity key, as hex.
- `chat()` prints the chat on each page. For a signed-in customer it first sets `window.RelayDeskSettings.user` with their ID, name, email and hash; for a guest it prints only the script.
- Every page is sent with `Cache-Control: private, no-store`, so no cache can hand one customer's signed page to someone else.

The sign-in itself is a stand-in: you pick an account from a list, with no password, so you can try both. Keep your real sign-in and take the three parts above.

```js title="JavaScript"
// app.mjs
import crypto from "node:crypto"

import express from "express"

const WIDGET_URL = "{{WIDGET_URL}}"
const { RELAYDESK_IDENTITY_KEY, RELAYDESK_WIDGET_KEY, SESSION_SECRET } = process.env
const PORT = Number(process.env.PORT ?? 3000)

// Your customers' accounts. In your app, they come from your database.
const ACCOUNTS = [
  { id: "4821", name: "Amina Hassan", email: "amina@example.com", company: "Kahawa Roasters" },
  { id: "3307", name: "Peter Njoroge", email: "peter.njoroge@example.com", company: "Baobab Café" },
]

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
function relaydeskUserHash(userId) {
  return crypto.createHmac("sha256", RELAYDESK_IDENTITY_KEY).update(String(userId)).digest("hex")
}

// JSON inside <script>: "<" is escaped, so a name like "</script>" can't end the tag early.
const scriptJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c")
const html = (text) => String(text).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

/** The chat for one page: vouching for the signed-in customer, or as a guest when nobody is. */
function chat(user) {
  const settings = user
    ? `<script>window.RelayDeskSettings = ${scriptJson({ user: { id: user.id, name: user.name, email: user.email, hash: relaydeskUserHash(user.id) } })};</script>\n  `
    : ""
  return `${settings}<script src="${WIDGET_URL}" data-relaydesk="${html(RELAYDESK_WIDGET_KEY)}" defer></script>`
}

function page(user, body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mlima Coffee wholesale</title>
</head>
<body>
  <h1>Mlima Coffee wholesale</h1>
  ${body}
  ${chat(user)}
</body>
</html>`
}

/* The sample's sign-in: a signed cookie with the account's ID. Use your own instead. */
const sign = (value) => crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("base64url")

function currentUser(req) {
  const cookie = /(?:^|;\s*)session=([\w.-]+)/.exec(req.headers.cookie ?? "")?.[1]
  if (!cookie) return null
  const [id, mac = ""] = cookie.split(".")
  const expected = sign(id)
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null
  return ACCOUNTS.find((account) => account.id === id) ?? null
}

const app = express()
app.use(express.urlencoded({ extended: false }))

// Every page depends on who's signed in, so none may be cached and shown to someone else.
app.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store")
  next()
})

app.get("/", (req, res) => {
  const user = currentUser(req)
  if (user) {
    return res.send(
      page(user, `<p>Signed in as ${html(user.name)}, ${html(user.company)}.</p>
  <form method="post" action="/sign-out"><button>Sign out</button></form>`)
    )
  }
  const options = ACCOUNTS.map((account) => `<option value="${html(account.id)}">${html(account.name)}, ${html(account.company)}</option>`).join("")
  res.send(
    page(null, `<form method="post" action="/sign-in">
    <label>Account <select name="account">${options}</select></label>
    <button>Sign in</button>
  </form>`)
  )
})

app.post("/sign-in", (req, res) => {
  const account = ACCOUNTS.find((candidate) => candidate.id === req.body?.account)
  if (!account) return res.status(400).send(page(null, "<p>There's no such account.</p>"))
  res.cookie("session", `${account.id}.${sign(account.id)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" })
  res.redirect(303, "/")
})

app.post("/sign-out", (req, res) => {
  res.clearCookie("session")
  res.redirect(303, "/")
})

app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`))
```

```python title="Python"
# app.py
import hashlib
import hmac
import json
import os

from flask import Flask, redirect, request, session
from markupsafe import escape

WIDGET_URL = "{{WIDGET_URL}}"
IDENTITY_KEY = os.environ["RELAYDESK_IDENTITY_KEY"]
WIDGET_KEY = os.environ["RELAYDESK_WIDGET_KEY"]

# Your customers' accounts. In your app, they come from your database.
ACCOUNTS = {
    "4821": {"id": "4821", "name": "Amina Hassan", "email": "amina@example.com", "company": "Kahawa Roasters"},
    "3307": {"id": "3307", "name": "Peter Njoroge", "email": "peter.njoroge@example.com", "company": "Baobab Café"},
}

app = Flask(__name__)
# Flask signs its session cookie with this. It's the sample's sign-in: use your own instead.
app.secret_key = os.environ["SESSION_SECRET"]
app.config.update(SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=os.environ.get("APP_ENV") == "production")


def relaydesk_user_hash(user_id) -> str:
    """HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex."""
    return hmac.new(IDENTITY_KEY.encode(), str(user_id).encode(), hashlib.sha256).hexdigest()


def chat(user) -> str:
    """The chat for one page: vouching for the signed-in customer, or as a guest when nobody is."""
    settings = ""
    if user:
        data = {"user": {"id": user["id"], "name": user["name"], "email": user["email"], "hash": relaydesk_user_hash(user["id"])}}
        # JSON inside <script>: "<" is escaped, so a name like "</script>" can't end the tag early.
        payload = json.dumps(data).replace("<", "\\u003c")
        settings = f"<script>window.RelayDeskSettings = {payload};</script>\n  "
    return f'{settings}<script src="{WIDGET_URL}" data-relaydesk="{escape(WIDGET_KEY)}" defer></script>'


def page(user, body: str) -> str:
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mlima Coffee wholesale</title>
</head>
<body>
  <h1>Mlima Coffee wholesale</h1>
  {body}
  {chat(user)}
</body>
</html>"""


@app.after_request
def no_shared_caching(response):
    # Every page depends on who's signed in, so none may be cached and shown to someone else.
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/")
def home():
    user = ACCOUNTS.get(session.get("account_id", ""))
    if user:
        return page(user, f"""<p>Signed in as {escape(user['name'])}, {escape(user['company'])}.</p>
  <form method="post" action="/sign-out"><button>Sign out</button></form>""")
    options = "".join(f"<option value=\"{escape(a['id'])}\">{escape(a['name'])}, {escape(a['company'])}</option>" for a in ACCOUNTS.values())
    return page(None, f"""<form method="post" action="/sign-in">
    <label>Account <select name="account">{options}</select></label>
    <button>Sign in</button>
  </form>""")


@app.post("/sign-in")
def sign_in():
    account = ACCOUNTS.get(request.form.get("account", ""))
    if not account:
        return page(None, "<p>There's no such account.</p>"), 400
    session.clear()
    session["account_id"] = account["id"]
    return redirect("/", 303)


@app.post("/sign-out")
def sign_out():
    session.clear()
    return redirect("/", 303)


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", "3000")))
```

### Run it

```bash
node app.mjs        # or: python app.py
```

Open `http://localhost:3000`, sign in as Amina Hassan, and choose the chat button. There's no name and email form: write a message and send it.
:::

## What happens in RelayDesk

The page Amina sees carries her ID and a hash only your server could make:

```html
<script>window.RelayDeskSettings = {"user":{"id":"4821","name":"Amina Hassan","email":"amina@example.com","hash":"9a1c…64 hex characters…"}};</script>
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

RelayDesk works out the hash again with the identity key. When it matches:

- The conversation belongs to the customer whose `identifier` is `4821`. If you followed [Keep customers in sync](/docs/cookbook/sync-customers), that's Amina's existing profile, with her company and custom fields; if there's no such customer yet, RelayDesk adds one with the name and email from the page.
- A shield beside the website chat on her profile shows the sign-in was verified, and the API reports the conversation with `identityStatus: "verified"`.
- Her history follows the ID, not the browser. Sign in as Amina in a private window or on a phone, open the chat, and the same conversation is there.
- If she chatted as a guest before signing in, that conversation joins her signed-in history.

When she signs out, the next page has no `RelayDeskSettings.user`, so the chat drops her conversation from that browser and starts a new guest session. Whoever uses the computer next can't scroll back through her orders.

## Test it

1. Sign in as Amina, open the chat and send "Can we move Friday's delivery to Thursday?". It arrives in RelayDesk on Amina Hassan's profile, with the verified shield.
2. Open a private window, sign in as Amina again, and open the chat: the conversation and your team's reply are there.
3. Sign out, open the chat: it's empty, and it asks for a name and email again (if your chat asks for them).
4. Sign in as Peter Njoroge: his chat is his own, with none of Amina's messages.
5. Try a forgery: start the app with a wrong `RELAYDESK_IDENTITY_KEY` and sign in as Amina. The hash no longer matches, so the chat treats her as a guest and the browser console says `RelayDesk: the signed-in user couldn't be verified (check the hash is HMAC-SHA256 of the id with this inbox's identity key), so they're chatting as a guest.`

## In a single-page app

Pages that don't reload need to tell the chat when someone signs in or out: `RelayDesk.identify()` with the user and the hash from your server, then `RelayDesk.shutdown()` and `RelayDesk.boot()` on sign-out. [Single-page apps](/docs/chat/single-page-apps#sign-in-and-out) has the code, including a React hook, and the [Next.js](/docs/chat/platforms/nextjs#signed-in-users), [React](/docs/chat/platforms/react#signed-in-users) and [Vue](/docs/chat/platforms/vue#signed-in-users) guides have it for their frameworks.

## Running it in production

- **Keep the identity key on the server.** Anyone with it can sign in to the chat as any customer. If it leaks, choose **Make a new key** in the **Identity verification** card and deploy the new one; signed-in visitors chat as guests until you do.
- **Never cache signed-in pages for other people.** The `Cache-Control: private, no-store` in this recipe matters: a CDN or page cache that served Amina's page to someone else would sign them in as her. Check your CDN's rules for pages behind your sign-in.
- **Sign an ID that never changes.** Use the account's database ID, not its email address, and pass exactly the string you signed. IDs can be up to 120 characters.
- **Sign on every page that has the chat.** A page without the user starts a guest session, which is what you want after sign-out, but not on a signed-in page you forgot.
- **Only signed-in visitors.** If the chat should be for customers with an account only, also switch on **Only signed-in visitors can chat**: guests see your welcome message but are asked to sign in before they can write.

## Related

:::cards
- icon:id-badge-2 [Identity verification](/docs/chat/identity-verification): How the hash is checked, what changes for verified visitors, and what goes wrong.
- icon:app-window [Single-page apps](/docs/chat/single-page-apps): Signing in and out without a page reload.
- icon:refresh [Keep customers in sync](/docs/cookbook/sync-customers): Give each RelayDesk customer your account ID, so verified chats land on the right profile.
- icon:shield [Website chat security](/docs/chat/security): What each key can do, and how visitors are kept apart.
:::
