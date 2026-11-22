---
title: Squarespace
description: Add the chat to a Squarespace site through the Footer field of the Code Injection panel, or to one page through its page settings.
keywords: squarespace, code injection, footer, custom code, page header code injection, 7.1, 7.0
---

Squarespace adds scripts through **Code Injection**. It's available on the Core, Plus and Advanced plans, and on some older plans such as Business and Commerce.

## Add the snippet {#add-the-snippet}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Open Code Injection

In the **Pages** panel, scroll below your pages to **Custom Code** and choose **Code Injection**. On version 7.0 sites, it's under **Website Tools → Code Injection** in the same panel.

### Paste into Footer and save

Paste your snippet into the **Footer** field, which Squarespace adds before the closing `</body>` tag on every page. Choose **Save**.

### Check in a private window

Open your site in a private window: the chat button appears in the corner.
:::

## On one page only {#one-page}

To show the chat on a single page, hover over the page in the **Pages** panel, choose its gear icon, then **Advanced**, and paste your snippet into **Page Header Code Injection**. That puts it in the page's `<head>`, where the snippet works as well.

## Things to know {#things-to-know}

- **Checkout.** Squarespace doesn't run custom code on checkout pages, so the chat doesn't appear there.
- **The editor.** If Squarespace has disabled scripts in your site preview, the chat doesn't show while you edit. Your visitors still get it: check in a private window.
- **Allowed websites.** If you use [Allowed websites](/docs/chat/install#allowed-websites), list your custom domain and your `.squarespace.com` address, if you want the chat there too.
