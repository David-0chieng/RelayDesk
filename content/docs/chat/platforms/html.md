---
title: Any HTML website
sidebarTitle: HTML
description: Add the chat to a site you edit yourself, from hand-written pages to Hugo, Jekyll, Django, Rails or Laravel templates. Paste one script tag before </body> in the layout every page uses.
keywords: html, static site, script tag, footer, layout, template, hugo, jekyll, django, rails, laravel, php
---

If you edit your site's HTML yourself, the chat takes one script tag in the template every page shares.

## Add the snippet {#add-the-snippet}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Paste it before `</body>`

Open the layout every page uses and paste the snippet right before the closing `</body>` tag:

```html title="index.html" {9}
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Mlima Coffee</title>
  </head>
  <body>
    <!-- your page -->
    <script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
  </body>
</html>
```

On a site of separate HTML files with no shared layout, add it to each page.

### Publish and check

Deploy the change, then open your site in a private window. The chat button appears in the corner. Send a test message and it shows up in your RelayDesk inbox.
:::

## Where the layout lives {#where-the-layout-lives}

Most tools have one file that wraps every page. Paste the snippet before `</body>` there:

| Tool | Usual file |
| --- | --- |
| Hugo | `layouts/baseof.html` (`layouts/_default/baseof.html` on sites made before Hugo 0.146) |
| Jekyll | `_layouts/default.html` |
| Django | Your base template, often `templates/base.html` |
| Ruby on Rails | `app/views/layouts/application.html.erb` |
| Laravel | Your Blade layout, often `resources/views/layouts/app.blade.php` |
| PHP includes | The footer file every page includes, like `footer.php` |

If your theme or template comes from someone else, look for a footer partial or a setting for extra scripts, so an update doesn't remove your change.

## Open the chat from your own link {#open-from-a-link}

Any link or button can open the chat. Add it anywhere on the page, for example next to your delivery information:

```html
<a href="#chat" onclick="window.RelayDesk && window.RelayDesk.open(); return false;">Questions about delivery? Chat with us</a>
```

To replace the round button with your own, hide it with `hideLauncher` (see [Use your own button](/docs/chat/customize#your-own-button)). For everything you can do from JavaScript, see the [JavaScript API](/docs/chat/javascript-api).

## Testing on your computer {#testing-locally}

Serve the page from a local web server rather than opening the file from your disk: browsers won't show the chat window in a page opened as `file://`. Any local server works, for example:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. If you've set [Allowed websites](/docs/chat/install#allowed-websites), add `localhost` to the list while you test.
