---
title: Single-page apps
description: The chat survives route changes on its own. Tell it when people sign in and out, hide it on routes where it doesn't belong, and load it only once.
keywords: spa, single-page app, react, vue, angular, svelte, client-side routing, route change, sign in, sign out, shutdown, boot, hide chat, unmount, ssr
---

In a single-page app, built with React, Vue, Angular, Svelte or similar, the page loads once and your router swaps what's on it. The chat fits that model: load it once and it stays on screen, with any open conversation, as people move around your app. Two things need a little code: signing in and out, and hiding the chat on routes where it doesn't belong.

## Load it once {#load-once}

Put the snippet in the HTML page your app is served from, usually `index.html`, or load it from the root layout in Next.js or Nuxt. There are exact steps for [React](/docs/chat/platforms/react), [Vue and Nuxt](/docs/chat/platforms/vue) and [Next.js](/docs/chat/platforms/nextjs).

Don't add the script from a route or component. If it runs a second time, the second copy does nothing and its settings are ignored, so a component that adds it with different settings has no effect. To load the chat later, for example after cookie consent, add it once from code: see [Load it later](/docs/chat/install#load-later).

## Route changes {#route-changes}

There's nothing to do. The chat doesn't reload when your router changes the page. Each time a visitor opens the chat, it notes the current address and page title, and a new conversation keeps the ones from when the visitor opened the chat to write. Your team sees them as **Page** in the conversation details, so give each route a meaningful `document.title`.

## Sign in and out {#sign-in-and-out}

The page doesn't reload when someone signs in or out of your app, so tell the chat yourself. Without this, the chat stays with whoever was signed in before, and the next person on the same computer would see their conversation until the page reloaded.

```js
// After someone signs in (the hash comes from your server, see Identity verification):
window.RelayDesk.identify({ id: user.id, name: user.name, email: user.email, hash: user.relaydeskHash })

// When they sign out: forget their chat on this browser, then start a fresh one for the next visitor.
window.RelayDesk.shutdown()
window.RelayDesk.boot()
```

- `identify()` switches the chat to the signed-in user's own conversation and history, even while it's open. The `hash` is what makes that safe: your server signs the user's ID with the inbox's identity key. See [Identity verification](/docs/chat/identity-verification).
- `shutdown()` removes the chat from the page and deletes the visitor token from this browser. `boot()` puts the chat back for a new visitor.
- If your page set `RelayDeskSettings.user` when it loaded, `boot()` would use that user again. Call `boot({ user: null })` instead.
- On a phone, call `RelayDesk.close()` before `shutdown()` if the chat might be open. Otherwise the page can stay unable to scroll until it reloads.

In React, a small hook keeps the chat in step with your app's user. Call `useRelayDeskUser(user)` once near the top of your app, and `resetRelayDesk()` from your sign-out handler:

```tsx title="use-relaydesk-user.ts"
import { useEffect } from "react"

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
}
```

The `declare global` block types only what this hook uses. If you add the full declaration from [JavaScript API → TypeScript](/docs/chat/javascript-api#typescript), delete it here: TypeScript won't accept two different types for `window.RelayDesk`. [React](/docs/chat/platforms/react#hooks) has the same hook with an unread-count hook to go with it, and [Vue](/docs/chat/platforms/vue#composables) has composables that do the same.

## Hide it on some routes {#hide-on-some-routes}

To keep the chat off some routes, a checkout or a full-screen editor, say, hide its container with CSS. The visitor keeps their conversation, and the chat comes back as it was when they return. Add this rule to your app's stylesheet:

```html
<style>
  html.no-chat #relaydesk-chat {
    display: none;
  }
</style>
```

Then set the class after each route change, for example from `router.afterEach` in Vue Router or an effect on `useLocation()` in React Router:

```js
function updateChat(path) {
  const hide = path.startsWith("/checkout")
  if (hide) window.RelayDesk?.close()
  document.documentElement.classList.toggle("no-chat", hide)
}
```

Closing the chat before hiding it matters on phones, where an open chat stops the page scrolling. A CSS rule works even before the chat has loaded. Setting the `hidden` attribute on `#relaydesk-chat` doesn't hide it: the chat's own styles override it.

## Removing the chat {#removing}

Unmounting a component doesn't remove the chat, and neither does removing the `<script>` tag: the chat lives on `<body>`, outside your app's components. To take it off the page completely, call `RelayDesk.shutdown()`. That also forgets the visitor, which is right for signing out but not for hiding the chat for a moment. `RelayDesk.boot()` brings it back.

## Server rendering {#server-rendering}

`window` only exists in the browser. Keep every call to `window.RelayDesk` in code that runs there: effects (`useEffect`), lifecycle hooks (`onMounted`) and event handlers. The hooks and composables on the [React](/docs/chat/platforms/react) and [Vue](/docs/chat/platforms/vue) pages already do.

## Testing {#testing}

A private window is a brand-new visitor every time. To start over in your normal window, run `RelayDesk.shutdown()` in the console and reload.
