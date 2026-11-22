---
title: WordPress
description: Add the chat to a WordPress site with the free WPCode plugin, or load it from a child theme or a small plugin. Then recognize signed-in users, and keep caching plugins from delaying it.
keywords: wordpress, wp, wpcode, plugin, functions.php, wp_enqueue_script, child theme, woocommerce, wp rocket, litespeed
---

There are two ways to add the chat to WordPress. The WPCode plugin needs no code and survives theme changes. Developers can load it from a child theme or a small plugin instead, which also lets you vouch for signed-in users.

## With the WPCode plugin {#wpcode}

:::steps
### Copy your snippet

In RelayDesk, go to **Settings → Inboxes → Website chat** and choose **Copy** in **Add the chat to your website**.

### Install WPCode

In your WordPress admin, go to **Plugins → Add New Plugin**, search for "WPCode", then choose **Install Now** and **Activate**.

### Open Header & Footer

Go to **Code Snippets → Header & Footer**. The page has three fields: **Header**, **Body** and **Footer**.

### Paste into Footer and save

Paste your snippet into **Footer**, which WPCode prints right above `</body>` on every page. Choose **Save Changes**, at the top right of the page.

### Clear your cache and check

If you use a caching plugin, clear its cache. Then open your site in a private window: the chat button appears in the corner.
:::

Because the snippet lives in WPCode rather than in your theme, it stays when you update or switch themes.

## From your theme or a plugin {#from-code}

Developers can load the chat the WordPress way, with `wp_enqueue_script`. WordPress prints the script tag itself, so the widget key goes in `RelayDeskSettings` instead of a `data-relaydesk` attribute. That also keeps it working with plugins that rewrite script tags.

```php title="functions.php"
<?php
// In your (child) theme's functions.php, or a small plugin.
add_action('wp_enqueue_scripts', function () {
    wp_enqueue_script('relaydesk-chat', '{{WIDGET_URL}}', [], null, ['in_footer' => true, 'strategy' => 'defer']);
    wp_add_inline_script('relaydesk-chat', 'window.RelayDeskSettings = { token: "YOUR_WIDGET_KEY" };', 'before');
});
```

Put it in a child theme's `functions.php`: an update to the parent theme replaces the parent's files, along with anything you added to them. Or make it a plugin of its own, so it doesn't depend on the theme at all. Save the same code as `wp-content/plugins/relaydesk-chat/relaydesk-chat.php`, with a plugin header at the top:

```php title="relaydesk-chat.php"
<?php
/**
 * Plugin Name: RelayDesk chat
 * Description: Adds the RelayDesk website chat to every page.
 */

add_action('wp_enqueue_scripts', function () {
    wp_enqueue_script('relaydesk-chat', '{{WIDGET_URL}}', [], null, ['in_footer' => true, 'strategy' => 'defer']);
    wp_add_inline_script('relaydesk-chat', 'window.RelayDeskSettings = { token: "YOUR_WIDGET_KEY" };', 'before');
});
```

Then activate **RelayDesk chat** in **Plugins**.

The `strategy` option needs WordPress 6.3 or later. Older versions still load the script in the footer, without `defer`, and the chat works the same.

To leave the chat off some pages, return early from the function with WordPress's conditional tags, such as `is_front_page()`, or WooCommerce's `is_checkout()`.

## Signed-in users {#signed-in-users}

If people sign in to your WordPress site (members, or WooCommerce customers), your site can vouch for them with [identity verification](/docs/chat/identity-verification). Their chat history then follows them to every device, and they skip the name and email form.

:::steps
### Turn on identity verification

In RelayDesk, open **Settings → Inboxes → Website chat**, switch on **Verify signed-in visitors** and copy the **Identity key**.

### Keep the key in wp-config.php

Add it to `wp-config.php`, above the line that says to stop editing:

```php title="wp-config.php"
define('RELAYDESK_IDENTITY_KEY', 'paste-your-identity-key-here');
```

### Load the chat with the signed-in user

Use this instead of the code above. It loads the chat for everyone and, when someone is signed in, signs their WordPress user ID with your identity key:

```php title="functions.php"
<?php
// functions.php: load the chat, and vouch for whoever is signed in to WordPress.
// Put RELAYDESK_IDENTITY_KEY in wp-config.php: define('RELAYDESK_IDENTITY_KEY', '...');
add_action('wp_enqueue_scripts', function () {
    $settings = ['token' => 'YOUR_WIDGET_KEY'];
    $user = wp_get_current_user();
    if ($user->exists()) {
        $settings['user'] = [
            'id' => (string) $user->ID,
            'name' => $user->display_name,
            'email' => $user->user_email,
            'hash' => hash_hmac('sha256', (string) $user->ID, RELAYDESK_IDENTITY_KEY),
        ];
    }
    wp_enqueue_script('relaydesk-chat', '{{WIDGET_URL}}', [], null, ['in_footer' => true, 'strategy' => 'defer']);
    wp_add_inline_script('relaydesk-chat', 'window.RelayDeskSettings = ' . wp_json_encode($settings) . ';', 'before');
});
```
:::

When someone signs out, the next page they load has no user in it, and the chat starts a fresh guest session on that browser. There's nothing else to do.

> [!WARNING]
> A page built for a signed-in user now carries their ID and hash. Make sure your page cache never serves one user's page to another: most caching plugins skip signed-in users by default, but check any option that caches pages for logged-in users.

## Caching and speed plugins {#caching}

Caching and speed plugins, like WP Rocket or LiteSpeed Cache, can change how scripts load:

- **Delaying JavaScript** until someone scrolls, taps or moves the mouse makes the button appear late. Exclude `widget.js` from the delay.
- **Combining or minifying JavaScript** into one file breaks the chat, because the script works out your RelayDesk address from where it was loaded. Exclude `widget.js` from combining.

After changing these settings, clear the plugin's cache and check in a private window.

## WordPress.com {#wordpress-com}

On WordPress.com, installing plugins like WPCode and adding JavaScript to your site need a paid plan. On the free plan, use the [chat link](/docs/chat/customize#chat-link) instead: link to it from a menu item or button.
