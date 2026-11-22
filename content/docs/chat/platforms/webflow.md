---
title: Webflow
description: Add the chat to every page of a Webflow site with Footer code in your site settings, or to a single page with its page settings, then publish.
keywords: webflow, custom code, footer code, site settings, page settings, designer, publish
---

Webflow has a place for code that runs on every page: **Footer code**, in your site settings. Adding custom code needs a Core, Growth, Agency or Freelancer Workspace, or an active Site plan on the site, and you need to be a Site manager or Designer.

## Add the snippet {#add-the-snippet}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Open the Custom code tab

In Webflow, open your site's **Site settings** and go to the **Custom code** tab.

### Paste into Footer code and save

Paste your snippet into **Footer code**. Webflow puts it before the closing `</body>` tag on every page. Choose **Save changes**.

### Publish

Publish your site. Custom code shows in the Designer's preview, but visitors only get it once the site is published. Open your published site in a private window to see the chat button.
:::

## On one page only {#one-page}

To show the chat on a single page, like your contact or wholesale page, add the snippet to that page instead of the site:

:::steps
### Open the page's settings

In the Designer, open the **Pages** panel, hover over the page and choose its **Page settings** icon.

### Paste before the closing body tag

Under **Custom code**, paste your snippet into **Before `</body>` tag**, save, and publish.
:::

Don't add it both ways: the site-wide footer code already covers every page.

## Things to know {#things-to-know}

- **Allowed websites.** If you use [Allowed websites](/docs/chat/install#allowed-websites), list your custom domain and your `.webflow.io` address, if you want the chat there too.
- **Your own button.** To open the chat from a button you've designed, give it an ID in Webflow and follow [Use your own button](/docs/chat/customize#your-own-button). The script part goes in **Footer code**, after the snippet.
