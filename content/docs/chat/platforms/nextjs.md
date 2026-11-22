---
title: Next.js
description: Load the chat with next/script in your root layout or custom App, so it loads once and stays open across page changes. Then sign the current user's ID on the server and pass it to the chat from a small client component.
keywords: nextjs, next.js, next/script, app router, pages router, layout.tsx, _app.tsx, lazyOnload, server component, identity verification
---

In Next.js, load the chat with the `Script` component in the layout every page shares. It loads once, and stays on screen with any open conversation while people move between pages.

## Add the script {#add-the-script}

Copy your snippet from **Settings → Inboxes → Website chat** in RelayDesk to get your widget key, then add the script to your root layout (App Router) or your custom `App` (Pages Router):

:::tabs
### App Router

```tsx title="app/layout.tsx"
import Script from "next/script"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" strategy="lazyOnload" />
      </body>
    </html>
  )
}
```

### Pages Router

```tsx title="pages/_app.tsx"
import type { AppProps } from "next/app"
import Script from "next/script"

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <Script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" strategy="lazyOnload" />
    </>
  )
}
```
:::

`strategy="lazyOnload"` loads the script once the browser is idle, after everything else on the page, which suits a chat. `Script` passes extra attributes like `data-relaydesk` and `nonce` through to the script tag it writes.

Placing the script in a nested layout, like `app/(shop)/layout.tsx`, loads the chat only when someone first visits one of those routes. Once loaded, it stays on screen when they navigate elsewhere in your app. To hide it on some routes, see [Hide it on some routes](/docs/chat/single-page-apps#hide-on-some-routes).

## Signed-in users {#signed-in-users}

With [identity verification](/docs/chat/identity-verification), your server vouches for the signed-in user, so their chat history follows them between devices. In the App Router, the root layout can do the signing, because it runs on the server.

:::steps
### Store the identity key

In RelayDesk, open **Settings → Inboxes → Website chat**, switch on **Verify signed-in visitors**, and copy the **Identity key** into your environment as `RELAYDESK_IDENTITY_KEY`. Don't prefix it with `NEXT_PUBLIC_`: it must never reach the browser.

### Sign the user's ID on the server

`server-only` makes the build fail if this file is ever imported into client code:

```ts title="lib/relaydesk.ts"
import "server-only"

import crypto from "node:crypto"

/** HMAC-SHA256 of the user's ID, keyed with your inbox's identity key, as hex. */
export function relaydeskUserHash(userId: string) {
  return crypto.createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY!).update(userId).digest("hex")
}
```

### Add a client component that tells the chat

It uses the hooks from [React → Hooks](/docs/chat/platforms/react#hooks), saved as `lib/use-relaydesk.ts`. When the layout renders again without a user, after sign-out, it forgets their chat on this browser:

```tsx title="app/relaydesk-user.tsx"
"use client"

import { useEffect, useRef } from "react"

import { resetRelayDesk, useRelayDeskUser } from "@/lib/use-relaydesk"

type ChatUser = { id: string; name: string; email: string; relaydeskHash: string }

/** Tells the chat who's signed in, and forgets their chat when they sign out. */
export function RelayDeskUser({ user }: { user: ChatUser | null }) {
  useRelayDeskUser(user)
  const previous = useRef(user)
  useEffect(() => {
    if (previous.current && !user) resetRelayDesk()
    previous.current = user
  }, [user])
  return null
}
```

### Render it from your root layout

```tsx title="app/layout.tsx" {3,5,8-11,17}
import Script from "next/script"

import { relaydeskUserHash } from "@/lib/relaydesk"

import { RelayDeskUser } from "./relaydesk-user"

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser() // your own auth
  const chatUser = user
    ? { id: String(user.id), name: user.name, email: user.email, relaydeskHash: relaydeskUserHash(String(user.id)) }
    : null

  return (
    <html lang="en">
      <body>
        {children}
        <RelayDeskUser user={chatUser} />
        <Script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" strategy="lazyOnload" />
      </body>
    </html>
  )
}
```
:::

When someone signs in or out with a Server Action that revalidates or redirects, the layout renders again with the new user and the chat follows. If you sign people out entirely in the browser, call `resetRelayDesk()` from your sign-out handler as well.

In the Pages Router, return `relaydeskHash` with the current user from an API route or `getServerSideProps`, and call `useRelayDeskUser` in `_app.tsx`.

> [!WARNING]
> Reading the signed-in user makes the layout render for each request, which is what you want here. Don't cache these pages in a CDN or with `revalidate`: one user's ID and hash in a cached page would sign the next visitor in as them.

## Things to know {#things-to-know}

- **Content Security Policy.** If your app sets one, allow your RelayDesk address as described in [Content Security Policy](/docs/chat/install#content-security-policy). With a nonce-based policy, pass the nonce to `Script` as `nonce`.
- **Opening the chat from your own button**, and an unread count, work as in React: see [A help button with an unread count](/docs/chat/platforms/react#help-button).
- **Route changes** need nothing from you. See [Single-page apps](/docs/chat/single-page-apps).
