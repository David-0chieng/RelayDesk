---
title: Troubleshooting
description: What to do when the chat doesn't appear, the console shows a RelayDesk message, signed-in visitors aren't recognized, or messages and replies don't arrive.
keywords: not showing, not working, missing, console, error, 404, failed to fetch, csp, ad blocker, allowed websites, hash mismatch, identity, rate limit, debug
---

Most problems show up in one of two places: your browser's console on your own site, or the chat window itself.

To see the console, open your site, open the browser's developer tools ([[F12]], or [[Cmd]]+[[Option]]+[[I]] on a Mac) and choose **Console**. Every message the chat writes starts with `RelayDesk:`. The **Network** tab helps too: the chat's requests go to your RelayDesk address, under `/widget.js` and `/api/widget/`.

## The chat doesn't appear {#not-appearing}

:::accordion The chat button doesn't appear, and the console has no RelayDesk messages
The script isn't running on the page. View the page's source ([[Ctrl]]+[[U]], or [[Cmd]]+[[Option]]+[[U]] on a Mac) and search for `widget.js`.

- **It isn't there.** Check the change was saved and, on a site builder, published: Webflow, Wix and Squarespace only add custom code to the live site. Clear any page cache or CDN in front of your site. On WordPress and Shopify, check you edited the theme that's live. With Google Tag Manager, use **Preview** to see whether the tag fires.
- **It's there.** Look in the console for an error saying loading the script "violates the following Content Security Policy directive": add your RelayDesk address to `script-src` (see [Content Security Policy](/docs/chat/install#content-security-policy)). Otherwise an ad or privacy blocker may be stopping it: try a private window with extensions off.
- **It's running, but hidden.** `hideLauncher: true` in `RelayDeskSettings` hides the button on purpose, and a CSS rule on `#relaydesk-chat` hides the whole chat.
:::

:::accordion The button appears only after a scroll, a tap or a few seconds
A speed or caching plugin is delaying scripts until the visitor interacts, as WP Rocket and LiteSpeed Cache can on WordPress. Exclude `widget.js` from "delay JavaScript" and from combining or minifying JavaScript, then clear the cache. With Next.js, `strategy="lazyOnload"` waits until the browser is idle on purpose, which is usually a moment after the page has loaded.
:::

:::accordion The chat shows on some pages but not others
- The snippet is only in some templates. Themes often have more than one layout, and page-level code on Webflow, Wix and Squarespace only covers the pages you picked.
- Shopify's and Squarespace's checkout pages never run your theme's code, and a Shopify store's password page uses its own layout.
- A Tag Manager tag with a **Some Page Views** trigger only fires where its conditions match.
- In a single-page app, check for a CSS rule or class that hides `#relaydesk-chat` on some routes (see [Hide it on some routes](/docs/chat/single-page-apps#hide-on-some-routes)).
:::

## Messages in the console {#console-messages}

:::accordion `RelayDesk: add data-relaydesk="<widget key>" to the widget script tag.`
The script ran without a widget key. Copy the whole snippet again from **Settings → Inboxes → Website chat**: the key is the `data-relaydesk` attribute. If your site or tool rewrites script tags and drops attributes it doesn't know, pass the key in `RelayDeskSettings.token` instead, as in the [Google Tag Manager](/docs/chat/platforms/google-tag-manager) version of the snippet.
:::

:::accordion `RelayDesk: the chat widget couldn't load (status 404). Check the widget key, and that its inbox is turned on.`
RelayDesk doesn't know the key, or the inbox isn't taking chats. One of these:

- **The key is wrong.** It's mistyped, or copied from another workspace or from an inbox that's been deleted. Copy the snippet again.
- **The inbox is off.** Turn on **Inbox is on** in the inbox's **Inbox settings**.
- **The script isn't loaded from RelayDesk.** If `widget.js` was copied to your own server, or bundled into another file by a build tool or speed plugin, it asks your server instead of RelayDesk. Load it from `{{WIDGET_URL}}`.
:::

:::accordion `RelayDesk: the chat widget couldn't load (Failed to fetch). Check that {{BASE_URL}} can be reached from this page…`
The words in brackets depend on the browser: it couldn't reach RelayDesk at all. Look for an error right above it:

- "Connecting to … violates the following Content Security Policy directive": add your RelayDesk address to `connect-src`.
- Nothing else: an ad or privacy blocker, a company firewall or a network problem is in the way. Check you can open `{{WIDGET_URL}}` in the same browser.
:::

:::accordion `RelayDesk: the chat widget couldn't load (status 503). RelayDesk answered with an error; try again in a moment.`
RelayDesk was reached but couldn't answer, usually while it's restarting or being deployed. The chat appears on the next page load once it's back. If it keeps happening on a self-hosted install, check the server's logs.
:::

:::accordion The button appears, but the chat window stays empty
The browser won't load the chat window in its frame. Look in the console:

- "Framing … violates the following Content Security Policy directive": add your RelayDesk address to `frame-src`.
- A message about `frame-ancestors`, on a page opened from your disk (`file://`): browsers don't show the chat window there. Serve the page from a local web server instead (see [Testing on your computer](/docs/chat/platforms/html#testing-locally)).
:::

## Messages in the chat window {#chat-window-messages}

:::accordion The chat says "Chat isn't turned on for this website."
Your inbox has **Allowed websites**, and this site isn't on the list. Add the address the page is on, exactly as the browser shows it, in **Appearance and behaviour**. `www.mlimacoffee.com` and `mlimacoffee.com` are different hosts: add both, or use `*.mlimacoffee.com`, which covers the bare domain and every subdomain. See [Allowed websites](/docs/chat/install#allowed-websites).
:::

:::accordion The chat says "This chat wasn't found."
The inbox was turned off or deleted after the page loaded. Reload: if the inbox is off, the chat button disappears.
:::

:::accordion A message fails with "Your chat session expired. Reload the page to start again."
The visitor's session ended while the page was open. That happens when a signed-in session ends (a new identity key, or identity verification turned off) or, on a self-hosted RelayDesk, when `APP_SECRET` changes. Reloading the page starts a new session.
:::

:::accordion "You're sending messages very quickly" or "Too many new chats from this network"
The chat limits how fast visitors can act: 20 messages a minute per visitor, and 60 new chats an hour from one network (IP address). Wait a minute, or an hour for new chats. When you test from an office, every private window counts as a new chat from the same network. See [Limits on spam and abuse](/docs/chat/security#limits).
:::

:::accordion A file won't send
- "Too large (4 MB max)": files can be up to 4 MB each.
- "You can send images, PDFs, text and CSV files, Word, Excel and PowerPoint documents, audio, and MP4, MOV or WebM videos.": the file type isn't accepted. See [Attachments](/docs/chat/security#attachments) for the full list.
- No paperclip: visitors can attach files once they've sent their first message, up to five at a time.
:::

## Signed-in visitors {#signed-in-visitors}

:::accordion `RelayDesk: the signed-in user couldn't be verified (check the hash is HMAC-SHA256 of the id with this inbox's identity key), so they're chatting as a guest.`
The hash your page passed doesn't match the ID. Check that:

- your server uses the current identity key, with no extra spaces or line breaks from your environment file, and you've deployed it since your last **Make a new key**;
- you sign exactly the string you pass as `id` (`"042"` and `"42"` are different);
- the hash is the hex HMAC-SHA256 of the ID with the key, not a plain SHA-256 and not Base64.

Work out the expected hash by hand and compare: see [Check your hash](/docs/chat/identity-verification#check-your-hash).
:::

:::accordion `RelayDesk: identity verification is off for this inbox, so the user id was ignored.`
Your page passes an `id` and `hash`, but **Verify signed-in visitors** is off. Turn it on in the inbox's **Identity verification** card, or stop passing the ID. Until then, `name` and `email` still fill in the form.
:::

:::accordion Signed-in customers are told "Sign in to your account to chat with us."
**Only signed-in visitors can chat** is on, and this page didn't vouch for them. Check that it sets `RelayDeskSettings.user` (or calls `identify()`) with both `id` and `hash`: an `id` without a `hash` is ignored without a warning. Every page that loads the chat needs the user, not only the first.
:::

:::accordion Signed-in customers see "We couldn't confirm who you're signed in as."
**Only signed-in visitors can chat** is on, and the hash doesn't match. Fix it as for the "couldn't be verified" message above.
:::

:::accordion The next person on a shared computer sees the previous person's chat
A guest's chat belongs to the browser, so anyone using it later sees the same conversation. For signed-in customers:

- In a single-page app, call `RelayDesk.shutdown()` and `RelayDesk.boot()` when someone signs out (see [Sign in and out](/docs/chat/single-page-apps#sign-in-and-out)).
- Make sure no page cache serves one user's signed-in page, with their hash, to someone else.
:::

## Conversations and replies {#conversations}

:::accordion Messages from the chat don't show up in RelayDesk
- **Another inbox.** The key in your site's snippet may belong to a different inbox or workspace. Compare it with **Settings → Inboxes → Website chat**.
- **Another view.** New chats are in **Unassigned**, or assigned to someone straight away. Look in **All conversations**.
- **Not your inbox.** Agents only see conversations from inboxes they work in; admins see everything. Check **Who works in this inbox** in the inbox's settings.
- **Blocked.** A blocked customer's new conversations start out resolved. Look in resolved conversations, or unblock them.
- **Never sent.** A message that failed has a red error and **Retry** under it in the visitor's chat.
:::

:::accordion Replies don't reach the visitor
- **It's a note.** Private notes never appear in the chat. Send a reply.
- **They've left.** The reply waits in the chat: when they come back on the same browser, they see it, with a count on the button. If they left an email and your RelayDesk can send email, it's emailed to them after three minutes unseen.
- **They're on another browser or device.** A guest's chat lives in one browser. With [identity verification](/docs/chat/identity-verification), signed-in customers see their chat everywhere.
:::

## Looks and layout {#layout}

:::accordion Changes to the color or position don't show on my site
The button's color and position can take up to a minute to reach your site, and the chat window picks up changes the next time it loads. Reload the page after a minute.
:::

:::accordion The chat button covers something, or there are two chat buttons
Another chat tool, or a cookie banner, may be using the same corner. Remove the other tool, set **Position** to **Bottom left**, or hide the button with `hideLauncher` and open the chat from your own (see [Use your own button](/docs/chat/customize#your-own-button)). The chat sits above almost everything else on the page.
:::
