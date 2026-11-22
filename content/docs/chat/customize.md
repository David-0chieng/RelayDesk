---
title: Customize the chat
description: Change the chat's color, position and wording, ask for a name and email, set what visitors see outside business hours, and open the chat from your own button.
keywords: appearance, colour, color, position, heading, tagline, welcome message, pre-chat form, office hours, away message, greeting, hide launcher, custom button, chat link, language
---

Most of the chat's look and wording is set in RelayDesk, so you can change it without touching your website. A few things, like hiding the round button, are set in your page's code.

## Appearance and behaviour {#appearance}

Open **Settings → Inboxes → Website chat** and scroll to **Appearance and behaviour**. Change what you need and choose **Save changes**. The chat window picks up changes the next time it loads; the button's color and position can take up to a minute to reach your website.

| Setting | What it changes |
| --- | --- |
| **Colour** | The chat button, the header and the visitor's own messages, as a hex color like `#8b4a24`. The text on it switches between white and near-black, whichever is easier to read. |
| **Position** | **Bottom right** or **Bottom left**. The chat window and reply previews open on the same side. |
| **Heading** | The large title at the top of the chat, before the visitor has written. Up to 60 characters. |
| **Tagline** | The line under the heading. Up to 120 characters. |
| **Welcome message** | The first message in the chat, from your workspace name. Up to 500 characters. |
| **Usual reply time** | **In a few minutes**, **Within an hour** or **Within a day**. Visitors see it as "Typically replies in a few minutes", "Typically replies in under an hour" or "Typically replies within a day". |
| **Ask for name and email before the first message** | A short form above the message box. See [The name and email form](#pre-chat-form). |
| **Allowed websites** | The sites the chat may run on. See [Allowed websites](/docs/chat/install#allowed-websites). |

**Heading**, **Tagline** and **Welcome message** can't be empty: if you clear one and save, the old text stays. A color that isn't a six-digit hex code is refused with "Pick a colour like #f2a428."

The name at the top of the chat is your workspace name, from **Settings → General**. Teammates appear by first name, with the photo from their **Settings → Profile**.

### On phones {#on-phones}

On screens up to 520 pixels wide, the chat opens across the whole screen and the page behind it stops scrolling until it's closed. Everywhere, the chat follows the visitor's reduced-motion setting and closes with [[Esc]].

## The name and email form {#pre-chat-form}

With **Ask for name and email before the first message** on, new visitors see your **Form message** (up to 200 characters) and two fields, **Name** and **Email**, above the message box. It's on for new inboxes.

- **Email is required** makes visitors give an email before they can send their first message. Without it they're told "Add your email so we can reply if you leave." A name is always optional.
- The form only appears before a visitor's first message. Visitors [signed in through identity verification](/docs/chat/identity-verification) never see it: your website has already said who they are.
- If your page passes a name and email in [`RelayDeskSettings.user`](/docs/chat/javascript-api#settings), the form is filled in for them.

A visitor can type any email address, so treat it as what they told you. RelayDesk doesn't merge their conversation into an existing customer because the email matches; your team can [merge the two](/docs/customers) when it's the same person.

### Replies by email {#email-follow-up}

If your RelayDesk can send email, visitors who don't wait for an answer still get it. When a reply from your team has gone unseen for three minutes, and the visitor left an email address, RelayDesk emails it to them with a **Continue the conversation** button that reopens the chat. Visitors who started chatting without an email are offered **Get replies by email** in the chat, so they can get these emails too.

On a self-hosted RelayDesk, this needs `SMTP_URL` to be set. See [Environment variables](/docs/self-hosting/environment).

## Office hours {#office-hours}

The chat tells visitors whether someone's around, using your workspace's [business hours](/docs/automation/business-hours) (**Settings → Business hours**) and who's online:

| When | Visitors see |
| --- | --- |
| Within business hours, and someone who works in this inbox is online | **We're online**, with your usual reply time |
| Within business hours, but nobody from this inbox is online | **Leave us a message**, with your usual reply time |
| Outside business hours | **We're away right now**, and when you're back, like "Back tomorrow at 9:00 AM" |

Teammates count as online when their status is **Online** and they've had RelayDesk open in the last 90 seconds. Opening times are shown in the visitor's own time zone. Once a conversation has started, visitors who write outside your hours see "We're away right now. Leave a message and we'll get back to you" with the time you open. With **We keep set hours** off, you're always within business hours.

The chat keeps taking messages whatever it says. Two automatic replies on the same settings page can answer them:

- **Away message**: sent when someone writes outside business hours, at most once every 12 hours per conversation.
- **Greeting**: sent right after the first message of a new conversation, while you're open.

They apply to every channel, not only the website chat.

## Ratings {#ratings}

With **Send a survey when a conversation is resolved** on, in **Settings → General → Satisfaction surveys**, the chat asks your **Question** inside the conversation when you resolve it, as long as your team replied in it. It's on for new workspaces. Visitors pick one of five faces and can add a comment before choosing **Send feedback**. Each conversation gets one survey. See [Satisfaction](/docs/insights/satisfaction).

## Use your own button {#your-own-button}

To open the chat from your own button or link instead of the round one, hide the round button with `hideLauncher`. That also hides the reply previews next to it. Then call `RelayDesk.open()`:

```html
<button type="button" id="chat-with-us">Chat with us</button>

<script>
  window.RelayDeskSettings = { hideLauncher: true };

  document.getElementById("chat-with-us").addEventListener("click", function () {
    // Calls made before the chat has loaded open it as soon as it's ready.
    if (window.RelayDesk) window.RelayDesk.open();
  });
</script>
```

`RelayDeskSettings` has to be set before the chat script runs, so put this above the snippet. With the button hidden, the chat window opens in the corner where the button would be. To show an unread count on your button, see [Events](/docs/chat/javascript-api#events).

## The settings object {#settings-object}

Three things are set in your page rather than in RelayDesk, with `window.RelayDeskSettings` before the snippet:

```html
<script>
  window.RelayDeskSettings = {
    // Optional: fills in the chat's name and email fields.
    user: { name: "Amina Hassan", email: "amina@example.com" },
    // Optional: hide the round button and open the chat from your own.
    hideLauncher: false,
  };
</script>
<script src="{{WIDGET_URL}}" data-relaydesk="YOUR_WIDGET_KEY" defer></script>
```

The third, `token`, carries the widget key when you can't put it on the script tag, as in [Google Tag Manager](/docs/chat/platforms/google-tag-manager). Every field is described in the [JavaScript API](/docs/chat/javascript-api#settings).

## Share a chat link {#chat-link}

Every website chat inbox has a page of its own: the same chat, full screen, at `{{BASE_URL}}/widget/YOUR_WIDGET_KEY`. Find it in the inbox's settings under **Open the chat as a customer would**. Use it where a script can't go: an email signature, your social bios, a QR code on delivery receipts, or a "Contact us" link in a mobile app.

The page's title is "Chat with" and your workspace name, and search engines are asked not to index it. It keeps its own session, separate from the chat on your website, so a visitor who chatted on your site starts a new conversation there. The link in a reply email is the exception: it opens their existing conversation.

## What you can't change {#limits}

- **The chat's own wording.** Buttons, labels and status lines are in English. What visitors read first is yours to write: the heading, tagline, welcome message, form message, survey question, away message and greeting. Times and dates follow each visitor's browser.
- **The button itself.** Its size, icon and distance from the corner are fixed. To put the chat somewhere else on the page, hide the button and open the chat from your own.
- **Fonts and styles.** The chat runs in its own frame, so your site's CSS doesn't reach it.
- **"Powered by RelayDesk"** shows under the message box.
