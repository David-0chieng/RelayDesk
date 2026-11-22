---
title: Vue and Nuxt
sidebarTitle: Vue
description: Add the chat to a Vue or Nuxt app, then use small composables to tell it who's signed in, reset it on sign-out, and show an unread count on your own button.
keywords: vue, vue 3, nuxt, vite, composables, nuxt.config, app.head, single-page app, spa, unread badge
---

In a Vue app the chat loads once, with the page your app is served from, and stays on screen as people move between routes. Your components talk to it through `window.RelayDesk`.

## Add the snippet {#add-the-snippet}

Copy your snippet from **Settings → Inboxes → Website chat** in RelayDesk, so it has your key, and add it where your app's HTML is defined.

:::tabs
### Vue with Vite

Paste it before `</body>` in `index.html`, in the project root:

```html title="index.html" {10}
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My shop</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
    <script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
  </body>
</html>
```

### Nuxt

Nuxt writes the HTML for you, so add the script in `nuxt.config.ts`. `tagPosition: "bodyClose"` puts it before `</body>`:

```ts title="nuxt.config.ts"
export default defineNuxtConfig({
  app: {
    head: {
      script: [{ src: "{{WIDGET_URL}}", "data-relaydesk": "YOUR_WIDGET_KEY", defer: true, tagPosition: "bodyClose" }],
    },
  },
})
```
:::

## Composables {#composables}

These three cover what most apps need. Save them as `src/composables/useRelayDesk.ts`, or `composables/useRelayDesk.ts` in Nuxt, which imports them for you. For TypeScript, also add the declaration in [JavaScript API → TypeScript](/docs/chat/javascript-api#typescript).

```ts title="useRelayDesk.ts"
import { onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter } from "vue"

type ChatUser = { id: string; name: string; email: string; relaydeskHash: string }

/** Keeps the chat in step with who's signed in to your app. */
export function useRelayDeskUser(user: MaybeRefOrGetter<ChatUser | null>) {
  const sync = () => {
    const current = toValue(user)
    if (current) window.RelayDesk?.identify({ id: current.id, name: current.name, email: current.email, hash: current.relaydeskHash })
  }
  onMounted(() => {
    if (window.RelayDesk) sync()
    else window.addEventListener("relaydesk:ready", sync, { once: true })
  })
  watch(() => toValue(user), sync)
  onBeforeUnmount(() => window.removeEventListener("relaydesk:ready", sync))
}

/** Call this from your sign-out handler. */
export function resetRelayDesk() {
  window.RelayDesk?.shutdown()
  window.RelayDesk?.boot()
}

/** How many replies the visitor hasn't seen yet. */
export function useRelayDeskUnread() {
  const count = ref(0)
  const update = (value: number) => {
    count.value = value
  }
  // Fires once the chat is on the page, and again after boot(): a fresh chat has nothing unread.
  const ready = () => {
    count.value = 0
    window.RelayDesk?.off("unread", update)
    window.RelayDesk?.on("unread", update)
  }
  onMounted(() => {
    window.RelayDesk?.on("unread", update)
    window.addEventListener("relaydesk:ready", ready)
  })
  onBeforeUnmount(() => {
    window.removeEventListener("relaydesk:ready", ready)
    window.RelayDesk?.off("unread", update)
  })
  return count
}
```

They work whichever runs first, your app or the chat script: if `window.RelayDesk` isn't there yet, they wait for the `relaydesk:ready` event. Everything that touches `window` runs in the browser only, so they're safe in Nuxt's server rendering.

### Signed-in users {#signed-in-users}

Call `useRelayDeskUser` once, in `App.vue` or your main layout, with a ref or getter for the signed-in user. The `relaydeskHash` has to come from your server, which signs the user's ID with your inbox's identity key (see [Identity verification](/docs/chat/identity-verification)). Return it with the current user from your API:

```vue title="App.vue"
<script setup lang="ts">
import { useRelayDeskUser } from "./composables/useRelayDesk"

// Your own auth store: the signed-in user, including relaydeskHash from your server, or null.
const auth = useAuthStore()
useRelayDeskUser(() => auth.user)
</script>
```

In your sign-out handler, after your app has signed the user out, call `resetRelayDesk()`. It removes their chat from this browser and starts a fresh one, so the next person on the same computer can't read it.

### A help button with an unread count {#help-button}

Open the chat from your own button, and show how many replies are waiting:

```vue title="HelpButton.vue"
<script setup lang="ts">
import { useRelayDeskUnread } from "../composables/useRelayDesk"

const unread = useRelayDeskUnread()
const openChat = () => window.RelayDesk?.open()
</script>

<template>
  <button type="button" @click="openChat">
    Help
    <span v-if="unread > 0" class="badge">{{ unread }}</span>
  </button>
</template>
```

Templates can't reach `window` directly, which is why `openChat` lives in the script. The count goes back to 0 when the visitor opens the chat. To use this button instead of the round one, set `window.RelayDeskSettings = { hideLauncher: true }` in a script before the snippet.

## Things to know {#things-to-know}

- **Route changes.** There's nothing to do: the chat records the page address and title each time a visitor opens it. See [Single-page apps](/docs/chat/single-page-apps).
- **Hiding it on some routes.** Unmounting a component doesn't remove the chat. Hide it with CSS instead: see [Hide it on some routes](/docs/chat/single-page-apps#hide-on-some-routes).
- **Everything else** you can call is in the [JavaScript API](/docs/chat/javascript-api).
