---
title: Install the chat
description: Copy your snippet from Settings → Inboxes → Website chat, paste it before </body> on every page, and check that it works. Then limit it to your own websites and allow it in your Content Security Policy.
keywords: snippet, embed, script tag, setup, add chat to website, widget key, allowed websites, content security policy, csp, cookie consent
---

The chat is one line of HTML. Paste it once, in the part of your site that every page shares, and a chat button appears in the corner.

## Get your snippet {#your-snippet}

In RelayDesk, go to **Settings → Inboxes** and open **Website chat**. Every workspace starts with this inbox, and you need to be an admin to see it. The first card, **Add the chat to your website**, shows your snippet with a **Copy** button. It looks like this, with your widget key in place of `YOUR_WIDGET_KEY`:

```html
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

| Part | What it does |
| --- | --- |
| `src` | Loads the chat script from your RelayDesk address. Always load it from there, not from a copy on your own server: the script finds RelayDesk from its own address. |
| `data-relaydesk` | Your widget key, 24 letters, digits, `-` and `_`. It says which inbox the chat belongs to. It's public and safe in your HTML, and it isn't an API key. |
| `defer` | Runs the script after your page's HTML has been read, so the chat never holds up your page. |

> [!TIP]
> To try the chat before you install it, use **Open the chat as a customer would** in the same card. It opens the chat as a full page at `{{BASE_URL}}/widget/YOUR_WIDGET_KEY`, a link you can also share in emails, social bios or a QR code.

### Separate chats for separate sites {#several-sites}

The same snippet can go on as many sites as you like, and every conversation lands in the same inbox. To give a second site or brand its own look, team and widget key, add another inbox: **Settings → Inboxes → Add an inbox → Website chat**, give it a name and choose **Create inbox**. Its settings page opens with a new snippet in **Your chat is ready: add it to your website**.

## Paste it on every page {#paste-it}

Put the snippet right before the closing `</body>` tag, in the template every page uses: your layout, your footer include, or your site builder's setting for code on every page. There are exact steps for each platform:

| Your site | Where the snippet goes | Guide |
| --- | --- | --- |
| HTML you edit yourself | Before `</body>` in your shared layout | [HTML](/docs/chat/platforms/html) |
| WordPress | The **Footer** box in WPCode, or your theme's `functions.php` | [WordPress](/docs/chat/platforms/wordpress) |
| Shopify | `layout/theme.liquid`, above `</body>` | [Shopify](/docs/chat/platforms/shopify) |
| Webflow | **Site settings → Custom code → Footer code** | [Webflow](/docs/chat/platforms/webflow) |
| Wix | **Settings → Custom Code**, placed in **Body – end** | [Wix](/docs/chat/platforms/wix) |
| Squarespace | The **Footer** field of **Code Injection** | [Squarespace](/docs/chat/platforms/squarespace) |
| Google Tag Manager | A **Custom HTML** tag on **All Pages** | [Google Tag Manager](/docs/chat/platforms/google-tag-manager) |
| Next.js | `next/script` in your root layout | [Next.js](/docs/chat/platforms/nextjs) |
| React | `index.html` | [React](/docs/chat/platforms/react) |
| Vue and Nuxt | `index.html`, or `app.head` in `nuxt.config.ts` | [Vue](/docs/chat/platforms/vue) |

The snippet also works inside `<head>`, which helps on builders that only take code there. Either way, the button appears once the page has loaded.

## Check it works {#check-it-works}

:::steps
### Open your site in a private window

A private (incognito) window makes you a brand-new visitor and skips anything your browser has cached. A round button appears in the bottom right corner, or bottom left if you've changed **Position**.

### Send a message

Open the chat, fill in the form if it asks for your name and email, and send something like "Testing the chat". It appears in your RelayDesk inbox straight away. Open the conversation: the details panel shows the **Page** you wrote from and your **Browser**.

### Reply from RelayDesk

Answer it. The reply appears in the chat window as soon as you send it. Close the chat window first and you'll see the other half: a red count on the button and a preview of your reply beside it.
:::

If the button doesn't appear, open your browser's developer console on your site. The chat explains most problems there, in messages that start with `RelayDesk:`. [Troubleshooting](/docs/chat/troubleshooting) lists every one.

## Show it on some pages only {#some-pages}

The chat shows wherever the snippet is. To keep it off some pages, put the snippet only in the templates of the pages that should have it. Site builders have per-page settings for this:

- **Webflow:** the page's **Before `</body>` tag** custom code, instead of the site-wide footer code.
- **Wix:** **Choose specific pages** when you add the custom code.
- **Squarespace:** the page's **Page Header Code Injection**, under **Advanced** in its settings.
- **Google Tag Manager:** a **Some Page Views** trigger instead of **All Pages**.

In a single-page app the chat stays on screen through route changes once it has loaded. To hide it on some routes, see [Single-page apps](/docs/chat/single-page-apps#hide-on-some-routes).

## Load it later {#load-later}

You can also add the script from JavaScript, when you choose. That keeps the chat off the page until someone asks for it, or until they've accepted your cookie banner. This button loads the chat on the first click and opens it as soon as it's ready:

```html
<button type="button" id="chat-with-us">Chat with us</button>

<script>
  document.getElementById("chat-with-us").addEventListener("click", function () {
    if (window.RelayDesk) return window.RelayDesk.open();
    var script = document.createElement("script");
    script.src = "{{WIDGET_URL}}";
    script.setAttribute("data-relaydesk", "YOUR_WIDGET_KEY");
    script.onload = function () {
      window.RelayDesk.open();
    };
    document.body.appendChild(script);
  });
</script>
```

The chat keeps a visitor token in the browser's local storage, under a key starting with `relaydesk:`. It sets no cookies. If your consent tool asks how to categorize the chat, that's the storage it uses.

## Limit it to your own websites {#allowed-websites}

Your widget key is public, so anyone could copy your snippet onto another site. To stop the chat working there, list your sites in **Allowed websites**, in the **Appearance and behaviour** card of the inbox's settings, one per line. When the list is empty, every site is allowed.

| Entry | Allows |
| --- | --- |
| `https://shop.mlimacoffee.com` | Exactly that address: that scheme, host and port. |
| `mlimacoffee.com` | That host over `http` or `https`, on any port. Not its subdomains. |
| `*.mlimacoffee.com` | `mlimacoffee.com` and every subdomain of it, like `www.mlimacoffee.com` or `shop.mlimacoffee.com`. |

Entries aren't case-sensitive, a trailing `/` is ignored, and the list holds up to 20 entries. On a site that isn't on the list, the button still appears, but the chat window says "Chat isn't turned on for this website." and no conversation can start. RelayDesk's own pages always work: your help center and the chat link.

Remember the other addresses your site lives at: your store's own `.myshopify.com` address, your `.webflow.io` address, a staging site, or `localhost` while you test on your computer.

> [!NOTE]
> Allowed websites stops other sites from showing your chat. It doesn't keep anyone out of it: your chat link works anywhere. See [Security and privacy](/docs/chat/security#allowed-websites).

## Content Security Policy {#content-security-policy}

If your site sends a `Content-Security-Policy` header or meta tag, the browser blocks the chat until you allow your RelayDesk address. Add it to these directives, alongside what you already allow:

```text
script-src  {{BASE_URL}};
connect-src {{BASE_URL}};
frame-src   {{BASE_URL}};
img-src     {{BASE_URL}};
```

| Directive | Why the chat needs it | Without it |
| --- | --- | --- |
| `script-src` | Loads `widget.js`. | No button, and a console error that loading the script "violates the following Content Security Policy directive". |
| `connect-src` | Fetches the button's color and position. | No button, and `RelayDesk: the chat widget couldn't load (Failed to fetch).` |
| `frame-src` | The chat window is a frame from your RelayDesk address. | The button appears, but the window stays empty, and the console says framing it violates your policy. |
| `img-src` | Shows your teammate's photo in the reply preview beside the button. | The preview appears without the photo. |

A directive you don't set falls back to `default-src`, so a policy with only `default-src 'self'` blocks all four.

You don't need `'unsafe-inline'` for the chat. Its button is styled with a constructed stylesheet, which `style-src` doesn't block. If your policy uses nonces, put your page's nonce on the script tag. It also works with `'strict-dynamic'`, and older browsers that can't use constructed stylesheets get a `<style>` tag that carries the same nonce.

```html
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" nonce="YOUR_PAGE_NONCE" defer></script>
```

Your policy only covers your own page. The chat window is a page on your RelayDesk address with its own rules, so nothing inside it needs allowing.

## Take it off your site {#remove}

Delete the snippet, or turn the inbox off: switch off **Inbox is on** in the inbox's **Inbox settings** and choose **Save changes**. With the inbox off, the button disappears from every site that uses its key, the chat link stops working, and the browser console says the widget "couldn't load (status 404)". Conversations and customers are kept, and the chat comes back when you turn the inbox on again.
