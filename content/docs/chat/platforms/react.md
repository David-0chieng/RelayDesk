---
title: React
description: Add the chat to a React app through index.html, then use small hooks to tell it who's signed in, reset it on sign-out, and show an unread count on your own button.
keywords: react, vite, create react app, hooks, useEffect, single-page app, spa, typescript, unread badge
---

In a React app the chat loads once, from the HTML page your app is served from, and stays on screen as people move between routes. Your components talk to it through `window.RelayDesk`. For Next.js, see [Next.js](/docs/chat/platforms/nextjs) instead.

## Add the snippet {#add-the-snippet}

Paste your snippet before `</body>` in `index.html`. In a Vite project that file is in the project root; in Create React App it's `public/index.html`.

```html title="index.html" {10}
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My shop</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
    <script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
  </body>
</html>
```

Copy the snippet from **Settings → Inboxes → Website chat** in RelayDesk so it has your key. Don't load it from a component: the chat would still work, but `index.html` loads it once for the whole app with nothing to clean up.

## Types {#types}

If you use TypeScript, add a declaration for `window.RelayDesk` and `window.RelayDeskSettings`, so the hooks below type-check. Save it as `src/relaydesk.d.ts`:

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

Give it a different name from your other files: TypeScript ignores `relaydesk.d.ts` if there's also a `relaydesk.ts` next to it.

## Hooks {#hooks}

These three cover what most apps need. Save them as `src/use-relaydesk.ts`:

```ts title="use-relaydesk.ts"
import { useEffect, useState } from "react"

type ChatUser = { id: string; name: string; email: string; relaydeskHash: string }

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

/** How many replies the visitor hasn't seen yet. */
export function useRelayDeskUnread() {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const update = (value: number) => setCount(value)
    // Fires once the chat is on the page, and again after boot(): a fresh chat has nothing unread.
    const ready = () => {
      setCount(0)
      window.RelayDesk?.off("unread", update)
      window.RelayDesk?.on("unread", update)
    }
    window.RelayDesk?.on("unread", update)
    window.addEventListener("relaydesk:ready", ready)
    return () => {
      window.removeEventListener("relaydesk:ready", ready)
      window.RelayDesk?.off("unread", update)
    }
  }, [])
  return count
}
```

The hooks work whichever runs first, your app or the chat script: if `window.RelayDesk` isn't there yet, they wait for the `relaydesk:ready` event. They're safe in `StrictMode`, which runs effects twice in development.

### Signed-in users {#signed-in-users}

Call `useRelayDeskUser` once, high in your app, with the signed-in user or `null`. The `relaydeskHash` has to come from your server, which signs the user's ID with your inbox's identity key (see [Identity verification](/docs/chat/identity-verification)). Return it from the endpoint your app already uses to load the current user:

```tsx title="App.tsx"
import { resetRelayDesk, useRelayDeskUser } from "./use-relaydesk"

export function App() {
  // Your own auth: the signed-in user, including relaydeskHash from your server, or null.
  const { user, signOut } = useAuth()

  useRelayDeskUser(user)

  async function handleSignOut() {
    await signOut()
    resetRelayDesk()
  }

  return <Layout onSignOut={handleSignOut} />
}
```

When someone signs in, the chat switches to their own conversation and history, including chats they started on another device. `resetRelayDesk()` on sign-out removes their chat from this browser and starts a fresh one, so the next person on the same computer can't read it.

### A help button with an unread count {#help-button}

Open the chat from your own button, and show how many replies are waiting:

```tsx title="HelpButton.tsx"
import { useRelayDeskUnread } from "./use-relaydesk"

export function HelpButton() {
  const unread = useRelayDeskUnread()
  return (
    <button type="button" onClick={() => window.RelayDesk?.open()}>
      Help
      {unread > 0 ? <span className="badge">{unread}</span> : null}
    </button>
  )
}
```

The count goes back to 0 when the visitor opens the chat. If you'd rather this button replaced the round one, add `window.RelayDeskSettings = { hideLauncher: true }` in a script before the snippet in `index.html`.

## Things to know {#things-to-know}

- **Route changes.** There's nothing to do: the chat records the page address and title each time a visitor opens it. See [Single-page apps](/docs/chat/single-page-apps).
- **Hiding it on some routes.** Unmounting a component doesn't remove the chat. Hide it with CSS instead: see [Hide it on some routes](/docs/chat/single-page-apps#hide-on-some-routes).
- **Server rendering.** `window` only exists in the browser. Keep calls to `window.RelayDesk` in effects and event handlers, as the hooks above do.
- **Everything else** you can call is in the [JavaScript API](/docs/chat/javascript-api).
