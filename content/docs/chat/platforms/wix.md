---
title: Wix
description: Add the chat to a Wix site with Custom Code in your site's dashboard, placed at the end of the body on all pages.
keywords: wix, custom code, settings, development and integrations, body end, wix studio, wix editor
---

Wix adds third-party scripts through **Custom Code** in your site's dashboard. It works on Wix Editor and Wix Studio sites. Your site must be published and have a connected domain, and connecting a domain needs a paid Wix plan.

## Add the snippet {#add-the-snippet}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Open Custom Code

In your site's dashboard, go to **Settings**, then choose **Custom Code** in the **Development & integrations** section. Choose **+ Add Custom Code** at the top right.

### Paste and name it

Paste your snippet into the text box, and give it a name you'll recognize later, like "RelayDesk chat".

### Choose where it goes

- **Add Code to Pages:** choose **All pages**. Below it, **Load code once** and **Load code on each new page** both work: the chat ignores a second copy of its script, so it never appears twice.
- **Place Code in:** choose **Body – end**.

### Apply and check

Choose **Apply**. Custom code doesn't run in the editor, only on your published site, so open the live site in a private window to see the chat button.
:::

## Things to know {#things-to-know}

- **Some pages only.** Under **Add Code to Pages**, choose **Choose specific pages** and pick the pages from the list.
- **Changing your domain.** Wix deletes custom code snippets when you assign a different domain to your site. Add the snippet again afterwards, and update [Allowed websites](/docs/chat/install#allowed-websites) if you use it.
- **Turning it off.** Each snippet in **Custom Code** has a toggle, which is the quickest way to take the chat off your site for a while.
- **Another chat button.** If your site already has a chat button in the bottom right corner, remove that app, or set the RelayDesk chat's **Position** to **Bottom left** in [Customize](/docs/chat/customize).
