---
title: Google Tag Manager
description: Add the chat with a Custom HTML tag that fires on all pages. Tag Manager adds scripts after the page has loaded, so this version of the snippet passes the widget key in a setting.
keywords: google tag manager, gtm, custom html tag, trigger, all pages, some page views, container, publish
---

If your site already loads its scripts through Google Tag Manager, you can add the chat there without touching your site's code.

## Add the tag {#add-the-tag}

:::steps
### Copy your widget key

In RelayDesk, go to **Settings → Inboxes → Website chat**. Your widget key is the value of `data-relaydesk` in the snippet under **Add the chat to your website**.

### Create a Custom HTML tag

In your Tag Manager container, go to **Tags → New**, choose **Tag Configuration** and pick **Custom HTML**. Paste this version of the snippet into the **HTML** field, with your widget key:

```html
<script>
  window.RelayDeskSettings = { token: "YOUR_WIDGET_KEY" };
</script>
<script src="{{WIDGET_URL}}" async></script>
```

### Fire it on all pages

Under **Triggering**, choose **All Pages**. Name the tag, for example "RelayDesk chat", and choose **Save**.

### Preview, then publish

Choose **Preview** to check the tag fires on your site. Then choose **Submit** and **Publish**. Open your site in a private window: the chat button appears in the corner.
:::

Tag Manager writes the tag into the page with its own code, so this version passes the key in `RelayDeskSettings.token` instead of on the script tag. That works however the script tag ends up on the page. `async` lets the script load without waiting for anything else.

## If your page already sets RelayDeskSettings {#merge-settings}

The first line of the tag replaces `window.RelayDeskSettings`. If your page sets it too, for example with the signed-in user for [identity verification](/docs/chat/identity-verification), add the key to what's there instead:

```html
<script>
  window.RelayDeskSettings = Object.assign(window.RelayDeskSettings || {}, { token: "YOUR_WIDGET_KEY" });
</script>
<script src="{{WIDGET_URL}}" async></script>
```

Keep the signed-in user in your page itself, printed by your server, and never in Tag Manager: the user's hash has to come from your server, and the identity key must never reach a browser.

## Some pages only {#some-pages}

To show the chat on part of your site, give the tag a different trigger. Under **Triggering**, create a new trigger of the type **Page View**, choose **Some Page Views**, and add a condition such as **Page Path** starts with `/shop`. Use that trigger instead of **All Pages**.

## Things to know {#things-to-know}

- **Removing the chat.** Pausing or deleting the tag and publishing the container takes the chat off your site.
- **Content Security Policy.** If your site has one, it has to allow your RelayDesk address as well as Tag Manager. See [Content Security Policy](/docs/chat/install#content-security-policy).
- **Ad blockers.** Many ad and privacy blockers stop Tag Manager from loading, and the chat goes with it. If that matters for your visitors, add the snippet to your site directly instead. See [Install the chat](/docs/chat/install).
