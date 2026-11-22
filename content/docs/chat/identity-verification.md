---
title: Identity verification
description: When customers are signed in to your website, your server can vouch for them. Their chats follow them to every device, they skip the name and email form, and nobody can chat as them by typing their email.
keywords: identity verification, hmac, user hash, signed-in users, identity key, RELAYDESK_IDENTITY_KEY, secure mode, sign out, verified
---

Without identity verification, the chat knows a visitor only by a token in their browser. The name and email they type are what they told you, so your team shouldn't share account details on the strength of them. With identity verification on, your server signs the ID of whoever is signed in to your site, and RelayDesk checks the signature.

## What it changes {#what-it-changes}

For a signed-in visitor whose ID checks out:

- **Their chats follow them.** Their conversation and its history appear wherever they sign in: their phone, their laptop, a new browser.
- **They're matched to your customer record.** Conversations go to the RelayDesk customer whose `identifier` is their ID, such as one you created through the [API](/docs/api/contacts#identifier) or an import. If there isn't one, RelayDesk creates it, with the name and email you pass.
- **They skip the form.** Your site has already said who they are, so the chat doesn't ask for a name and email.
- **A guest chat carries on.** If they chatted as a guest in the same browser before signing in, that conversation joins their signed-in history.
- **Your team sees it.** A shield beside the website chat on their profile marks a verified sign-in. In the API, their conversations have `identityStatus: "verified"` and a `contactSourceId` of `user:` and their ID.

You can also keep the chat for signed-in customers only: see [Only signed-in visitors](#signed-in-only).

## Set it up {#set-up}

Your server signs the signed-in user's ID with a secret only you and RelayDesk know, the inbox's **identity key**. The page hands the ID and the signature, the **hash**, to the chat, and RelayDesk works out the hash again with the same key. Someone who changes the ID in their browser can't make a matching hash without the key.

:::steps
### Turn it on and copy the identity key {#turn-it-on}

Go to **Settings → Inboxes → Website chat** and, in **Identity verification**, switch on **Verify signed-in visitors**. Copy the **Identity key** that appears into your server's environment as `RELAYDESK_IDENTITY_KEY`.

### Sign the user's ID on your server {#sign-the-id}

The hash is HMAC-SHA256 of the user's ID, keyed with the identity key, written as 64 hex characters.

```js title="JavaScript"
import crypto from "node:crypto"

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
export function relaydeskUserHash(userId) {
  return crypto.createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY).update(String(userId)).digest("hex")
}
```

```python title="Python"
import hashlib
import hmac
import os


def relaydesk_user_hash(user_id) -> str:
    """HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex."""
    key = os.environ["RELAYDESK_IDENTITY_KEY"].encode()
    return hmac.new(key, str(user_id).encode(), hashlib.sha256).hexdigest()
```

```php title="PHP"
<?php

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
function relaydesk_user_hash(string|int $userId): string
{
    return hash_hmac('sha256', (string) $userId, getenv('RELAYDESK_IDENTITY_KEY'));
}
```

```ruby title="Ruby"
require "openssl"

# HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex.
def relaydesk_user_hash(user_id)
  OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("RELAYDESK_IDENTITY_KEY"), user_id.to_s)
end
```

```go title="Go"
package relaydesk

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
}
```

### Pass it to the chat {#pass-it-to-the-chat}

Print the user's details into the page, before the chat script. Here the hash comes from a server-side template (ERB); use whatever your site is built with.

```html
<script>
  window.RelayDeskSettings = {
    user: {
      id: "4821",                  // your user ID, as a string
      name: "Amina Hassan",
      email: "amina@example.com",
      hash: "<%= relaydesk_user_hash(current_user.id) %>"  // made on your server
    }
  };
</script>
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

Do this on every page that loads the chat. A signed-in session only lasts while your pages keep vouching for the same user: on a page without them, the visitor chats as a guest.
:::

There's ready-made code for [WordPress](/docs/chat/platforms/wordpress#signed-in-users), [Next.js](/docs/chat/platforms/nextjs#signed-in-users), [React](/docs/chat/platforms/react#signed-in-users) and [Vue](/docs/chat/platforms/vue#signed-in-users).

> [!WARNING]
> A page with a user's ID and hash in it must only ever reach that user. Don't let a CDN or page cache serve signed-in pages to other visitors: a cached hash would sign the next visitor in as someone else.

## Signing in and out {#signing-out}

On a site where each page comes from your server, there's nothing extra to do. The first page after someone signs in carries their user, and the chat switches to their conversation. The first page after they sign out has no user, and the chat starts a fresh guest session on that browser.

In a single-page app the page doesn't reload, so tell the chat yourself. Have your server return the hash with the signed-in user (from your `/me` endpoint, say), then:

```js
// After someone signs in (the hash comes from your server, see Identity verification):
window.RelayDesk.identify({ id: user.id, name: user.name, email: user.email, hash: user.relaydeskHash })

// When they sign out: forget their chat on this browser, then start a fresh one for the next visitor.
window.RelayDesk.shutdown()
window.RelayDesk.boot()
```

See [Single-page apps](/docs/chat/single-page-apps#sign-in-and-out) for the details, including a React hook.

## Rules for the ID {#rules}

- Use something that never changes and is never reused, like the user's ID in your database. Not their email: people change emails.
- Sign exactly the string you pass as `id`. `"42"` and `"042"` are different IDs with different hashes. Numbers are turned into strings, so `42` and `"42"` are the same.
- IDs can be up to 120 characters.
- The hash is 64 hex characters, upper or lower case. A Base64 digest, or a plain SHA-256 of the ID without the key, never matches.
- The ID becomes the customer's `identifier`, so it's how you find them with [List customers](/docs/api/contacts/list).

## Only signed-in visitors {#signed-in-only}

Once verification is on, you can switch on **Only signed-in visitors can chat** in the same card. Guests still see the chat button and your welcome message, but the message box is replaced by "Sign in to your account to chat with us." This suits account-only products, like a customer portal or the wholesale ordering area Mlima Coffee runs for cafés.

A signed-in visitor whose hash doesn't check out can't chat either. Their chat window says "We couldn't confirm who you're signed in as. Reload the page, or sign in again." with a **Try again** button.

## When the hash doesn't match {#when-it-goes-wrong}

| Situation | What happens |
| --- | --- |
| The hash is wrong | The visitor chats as a guest, and the browser console says `RelayDesk: the signed-in user couldn't be verified (check the hash is HMAC-SHA256 of the id with this inbox's identity key), so they're chatting as a guest.` |
| The hash is wrong, with **Only signed-in visitors can chat** on | The chat window shows "We couldn't confirm who you're signed in as." and the visitor can't write. |
| You pass an `id` without a `hash` | The `id` is ignored, without a warning. `name` and `email` still fill in the form. |
| You pass an `id` while verification is off | The console says `RelayDesk: identity verification is off for this inbox, so the user id was ignored.` |
| You turn verification off | Signed-in sessions end, and everyone chats as a guest. |
| You make a new identity key | Every signed-in session made with the old key ends. Signed-in visitors chat as guests until your server signs with the new key. Their conversations are kept. |

### Check your hash {#check-your-hash}

Work out the hash for one user by hand and compare it with what your page prints. For the user ID 4821:

```bash
node -e 'console.log(require("crypto").createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY).update("4821").digest("hex"))'
```

Or with OpenSSL, which prints the same hex after `SHA2-256(stdin)=`:

```bash
printf '%s' 4821 | openssl dgst -sha256 -hmac "$RELAYDESK_IDENTITY_KEY"
```

`printf '%s'` matters: `echo` adds a newline, which changes the hash.

> [!CAUTION]
> Anyone with the identity key can sign in to the chat as any of your customers and read their conversations. Keep it on your server, never in JavaScript that reaches the browser. If it leaks, choose **Make a new key** in the **Identity verification** card and deploy the new key.
