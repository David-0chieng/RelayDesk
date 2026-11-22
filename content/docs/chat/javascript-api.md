---
title: JavaScript API
description: Control the chat from your own code. Open and close it, tell it who's visiting, react when replies arrive, and reset it when someone signs out.
keywords: window.RelayDesk, RelayDeskSettings, open, close, toggle, identify, on, off, shutdown, boot, events, unread, relaydesk:ready, hideLauncher, typescript
---

Once the chat script has run, `window.RelayDesk` lets your code open the chat, say who the visitor is, and hear about new replies. Settings in `window.RelayDeskSettings` change how the chat starts.

- [`RelayDeskSettings`](#settings): the widget key, the visitor's details and `hideLauncher`, set before the script.
- [`open()`](#open), [`close()`](#close) and [`toggle()`](#toggle): show and hide the chat window.
- [`identify(user)`](#identify): tell the chat who the visitor is after the page has loaded.
- [`on(event, handler)`](#on) and [`off(event, handler)`](#off): listen for `open`, `close` and `unread`.
- [`shutdown()`](#shutdown) and [`boot(settings)`](#boot): forget the visitor when someone signs out, then start again.
- [`relaydesk:ready`](#ready): a browser event on `window` when the chat is on the page.

## Settings {#settings}

To change how the chat starts, set `window.RelayDeskSettings` before the chat script tag. Everything in it is optional.

```html
<script>
  window.RelayDeskSettings = {
    // Optional: fills in the chat's name and email fields.
    user: { name: "Amina Hassan", email: "amina@example.com" },
    // Optional: hide the round button and open the chat from your own.
    hideLauncher: false,
  };
</script>
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

| Field | Type | What it does |
| --- | --- | --- |
| `token` | string | Your widget key, when you can't put it on the script tag as `data-relaydesk`, as in [Google Tag Manager](/docs/chat/platforms/google-tag-manager) or [WordPress](/docs/chat/platforms/wordpress#from-code). The attribute wins when both are set. |
| `user` | object | Who the visitor is, if you know. See below. |
| `hideLauncher` | boolean | Hides the round button and the reply previews next to it, for when you open the chat from your own button. Defaults to `false`. |

The chat reads `RelayDeskSettings` once, when its script runs. Changing it later does nothing: use [`identify()`](#identify) to update the visitor, or [`boot()`](#boot) after `shutdown()`.

### The user object {#user}

| Field | What it does |
| --- | --- |
| `name` | Fills in the form's **Name** field, and is added to the customer's profile if it has no name yet. Up to 80 characters. |
| `email` | Fills in **Email** the same way. Up to 200 characters, and ignored if it doesn't look like an email address. |
| `id` | Your ID for a signed-in user. Up to 120 characters; a number is turned into a string. Ignored without `hash`. |
| `hash` | HMAC-SHA256 of `id` with the inbox's identity key, as 64 hex characters, made on your server. |

Anyone can put any `name` and `email` in a page, so treat them as what the visitor told you. `id` and `hash` together sign the visitor in, so their chats follow them between devices: see [Identity verification](/docs/chat/identity-verification).

## Methods {#methods}

`window.RelayDesk` exists as soon as the script has run, which with `defer` is right after your page's HTML has been read. Before that it's `undefined`, so check for it (`window.RelayDesk?.open()`) or wait for [`relaydesk:ready`](#ready).

### `RelayDesk.open()` {#open}

Opens the chat window and moves keyboard focus into it. If the chat is still loading, it opens as soon as it's ready, so a button wired to `open()` works from the first click. Calling it when the chat is already open does nothing. Fires [`open`](#events).

On screens up to 520 pixels wide, the chat covers the whole screen and the page behind it stops scrolling until it closes.

### `RelayDesk.close()` {#close}

Closes the chat window, and cancels an `open()` that's waiting for the chat to load. The conversation carries on: replies that arrive while it's closed show as unread. Fires [`close`](#events) if the window was open. Visitors can also close it with [[Esc]] or the close button.

### `RelayDesk.toggle()` {#toggle}

Opens the chat if it's closed, and closes it if it's open or about to open.

### `RelayDesk.identify(user)` {#identify}

Tells the chat who the visitor is after the page has loaded, with the same fields as [`user`](#user). Use it when someone signs in to a single-page app.

```js
// After someone signs in (the hash comes from your server, see Identity verification):
window.RelayDesk.identify({ id: user.id, name: user.name, email: user.email, hash: user.relaydeskHash })
```

- With a valid `id` and `hash`, and identity verification on, the chat switches to that user's own conversation and history, even if it's open.
- With only `name` and `email`, it fills in the form, and adds them to the customer's profile where they're missing.
- Called before the chat window has loaded, the details are kept and used when it does.
- It never signs anyone out. For that, use [`shutdown()`](#shutdown) and [`boot()`](#boot).

### `RelayDesk.on(event, handler)` {#on}

Calls `handler` each time `event` happens. See [Events](#events). Errors thrown by your handler are logged to the console and don't affect the chat.

### `RelayDesk.off(event, handler)` {#off}

Stops calling a handler you added with `on()`. Pass the same function you passed to `on()`.

### `RelayDesk.shutdown()` {#shutdown}

Removes the chat from the page and deletes this browser's visitor token, so whoever uses the browser next starts a new conversation. Call it when someone signs out. The conversation itself stays in RelayDesk.

Handlers you added with `on()` stay attached, ready for [`boot()`](#boot). `shutdown()` doesn't fire `close`.

> [!WARNING]
> On a phone, calling `shutdown()` while the chat is open leaves the page unable to scroll until it reloads. Call `RelayDesk.close()` first if the chat might be open.

### `RelayDesk.boot(settings)` {#boot}

Starts the chat again after `shutdown()`, as a new visitor. It does nothing while the chat is on the page. `settings` is optional, and is combined with the `RelayDeskSettings` the page started with; the widget key can't change.

```js
// When they sign out: forget their chat on this browser, then start a fresh one for the next visitor.
window.RelayDesk.shutdown()
window.RelayDesk.boot()
```

If your page put the signed-in user in `RelayDeskSettings.user`, `boot()` uses that user again. Pass `boot({ user: null })` to start without them, or `boot({ user: nextUser })` for the next person.

## Events {#events}

| Event | When | Handler gets |
| --- | --- | --- |
| `open` | The chat window opened. | Nothing |
| `close` | The chat window closed. | Nothing |
| `unread` | The chat reported how many replies the visitor hasn't seen. | The count, a number |

`unread` fires whenever the chat reports its count: when it loads, when it opens or closes, and when a reply arrives. It can repeat the same number, so treat it as the current count rather than a change. The count is 0 while the chat is open. The red badge on the round button shows "9+" above nine, but your handler gets the real number.

The chat only counts once its window has loaded. For a new visitor, that's the first time they point at or open the chat; for a visitor who has chatted before, it's as soon as the page loads, so their unread replies show straight away.

### relaydesk:ready {#ready}

A browser event on `window`, fired when the chat button is on the page (also with `hideLauncher`), and again after each `boot()`. It's the moment to add handlers if your code might run before the chat script:

```js
function showUnread(count) {
  const badge = document.querySelector("#help-badge")
  badge.textContent = count > 0 ? String(count) : ""
  badge.hidden = count === 0
}

function listen() {
  window.RelayDesk.on("unread", showUnread)
}

// window.RelayDesk exists once the script has run; relaydesk:ready fires when the chat is on screen.
if (window.RelayDesk) listen()
else window.addEventListener("relaydesk:ready", listen, { once: true })
```

## Examples {#examples}

### Open the chat from a link {#open-from-a-link}

```html
<a href="#chat" onclick="window.RelayDesk && window.RelayDesk.open(); return false;">Questions? Chat with us</a>
```

### Open it from a shared link {#open-from-a-url}

Send customers to a page with the chat already open, like `https://mlimacoffee.com/wholesale#chat`:

```html
<script>
  window.addEventListener("relaydesk:ready", function () {
    if (window.location.hash === "#chat") window.RelayDesk.open();
  });
</script>
```

### Your own chat button {#custom-button}

```html
<button type="button" id="chat-with-us">Chat with us</button>

<script>
  window.RelayDeskSettings = { hideLauncher: true };

  document.getElementById("chat-with-us").addEventListener("click", function () {
    // Calls made before the chat has loaded open it as soon as it's ready.
    if (window.RelayDesk) window.RelayDesk.open();
  });
</script>
```

For React and Vue versions, with an unread count, see [React](/docs/chat/platforms/react#help-button) and [Vue](/docs/chat/platforms/vue#help-button).

## The chat on your page {#on-the-page}

- The script adds one element at the end of `<body>`, `<div id="relaydesk-chat">`. Inside its shadow root are the button, the reply preview and the frame that holds the chat window.
- It sits above almost everything else on the page. Its button is labeled "Open chat", "Open chat, 2 unread" or "Close chat" for screen readers.
- The chat window loads the first time a visitor points at or focuses the button, or opens the chat. For visitors who have chatted before, it loads with the page.
- Loading the script twice does no harm: the second copy does nothing, and its settings are ignored.
- The chat keeps its visitor token in local storage under `relaydesk:` and your widget key. It sets no cookies.

## TypeScript {#typescript}

The chat script doesn't come with type definitions. This declaration covers everything on this page; save it as `relaydesk.d.ts` in your project:

```ts title="relaydesk.d.ts"
// Types for the RelayDesk chat script: window.RelayDesk and window.RelayDeskSettings.
export {}

type RelayDeskUser = {
  id?: string | number
  name?: string
  email?: string
  hash?: string
}

declare global {
  interface Window {
    RelayDeskSettings?: {
      token?: string
      user?: RelayDeskUser | null
      hideLauncher?: boolean
    }
    RelayDesk?: {
      readonly loaded: true
      open(): void
      close(): void
      toggle(): void
      identify(user: RelayDeskUser | null): void
      on(event: "unread", handler: (count: number) => void): void
      on(event: "open" | "close", handler: () => void): void
      off(event: "unread", handler: (count: number) => void): void
      off(event: "open" | "close", handler: () => void): void
      shutdown(): void
      boot(settings?: { user?: RelayDeskUser | null; hideLauncher?: boolean }): void
    }
  }
}
```

TypeScript skips a `relaydesk.d.ts` that sits next to a `relaydesk.ts`, so give your other files different names.
