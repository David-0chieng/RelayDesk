---
title: Shopify
description: Add the chat to every page of your Shopify store by pasting the snippet into your theme's theme.liquid file.
keywords: shopify, liquid, theme.liquid, theme code, online store, ecommerce, store
---

On Shopify, the chat goes in your theme's main layout file, `theme.liquid`, which wraps every page of your online store.

## Add the snippet {#add-the-snippet}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Open your theme's code

In your Shopify admin, go to **Online Store**. Next to your current theme, open the **⋯** menu and choose **Edit code**.

### Edit theme.liquid

In the **layout** folder, open `theme.liquid`. Find the closing `</body>` tag near the end of the file ([[Ctrl]]+[[F]], or [[Cmd]]+[[F]] on a Mac, then search for `</body>`) and paste your snippet on the line above it:

```liquid title="layout/theme.liquid"
    <script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
  </body>
</html>
```

### Save and check

Choose **Save**. Open your store in a private window: the chat button appears on every page of your online store.
:::

Keep `defer` on the tag. Shopify's code editor warns about scripts without it, because they hold up the page while they load.

## Things to know {#things-to-know}

- **Paid themes.** You can only edit a theme's code after you've bought it, so a paid theme on a trial can't have the chat yet.
- **Make a backup first.** Shopify suggests duplicating your theme before editing its code, so you can go back if something goes wrong.
- **Theme updates and new themes.** When you update your theme or switch to another one, check that the snippet is still in `theme.liquid`. If your code changes clash with an update, Shopify leaves all of them out of the updated copy, and a new theme has its own `theme.liquid`.
- **Checkout.** Shopify's checkout and order status pages don't use your theme, so the chat doesn't appear there.
- **Password page.** While your store is password-protected, the password page uses a separate layout, so you won't see the chat until you've entered the password.
- **Allowed websites.** If you use [Allowed websites](/docs/chat/install#allowed-websites), list your custom domain and your store's `.myshopify.com` address.

To show the chat on some pages only, see [Show it on some pages only](/docs/chat/install#some-pages). To open it from a button in your theme, see [Use your own button](/docs/chat/customize#your-own-button).
