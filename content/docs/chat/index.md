---
title: Website chat
sidebarTitle: Overview
description: A chat button for your website. Visitors write in, the conversation lands in your RelayDesk inbox, and your team's replies appear in the chat as they're sent.
keywords: widget, live chat, chat button, launcher, embed, messenger, website chat
---

The website chat puts a round button in the corner of your site. A visitor opens it and writes to you, and the message arrives in your RelayDesk inbox next to your email, WhatsApp and social conversations. Your team answers from RelayDesk, and each reply shows up in the visitor's chat the moment it's sent.

It's one line of HTML, so it works on any website, site builder or framework.

:::cards cols=3
- icon:download [Install the chat](/docs/chat/install): Copy your snippet, paste it before `</body>`, and check that it works.
- icon:palette [Customize it](/docs/chat/customize): Color, position, greeting, the name and email form, and your own button.
- icon:code [JavaScript API](/docs/chat/javascript-api): Open the chat from your code, say who's visiting, and count unread replies.
:::

## What visitors see {#what-visitors-see}

The button opens a chat window over your page, or across the whole screen on a phone. Before writing, visitors see:

- your workspace name, with your **Heading** and **Tagline** in large type at the top;
- who's around: **We're online**, **Leave us a message** or **We're away right now**, with the faces of up to three teammates and when you're likely to reply;
- your **Welcome message**, as the first message in the chat;
- a short form for their name and email, if you ask for them.

Once they've written, the window becomes a conversation. Replies come with the teammate's first name and photo, a typing indicator shows while someone is writing, and the paperclip lets them send a file. When the window is closed, a new reply puts a red count on the button and a preview of the reply beside it. If they leave and come back on the same browser, the conversation is still there.

## What it can do {#what-it-can-do}

- **Conversations with context.** Each chat is a conversation in your inbox, with the page the visitor wrote from and their browser. Assign it, label it and reply like any other conversation.
- **Files both ways.** Visitors can send images, PDFs, Office documents, audio and short videos up to 4 MB each, after their first message. Your team can send files back.
- **Office hours.** Outside your [business hours](/docs/automation/business-hours) the chat tells visitors when you'll be back, in their own time zone, and keeps taking messages.
- **Email follow-up.** If a visitor left their email and isn't around when you answer, replies they haven't seen after three minutes are emailed to them with a link back to the chat. This needs your RelayDesk to be able to send email.
- **Ratings.** When you resolve a conversation, the chat can ask the visitor to rate the help they got, right in the window.
- **Signed-in customers.** With [identity verification](/docs/chat/identity-verification), customers signed in to your site get their chat history on every device, and your team knows who they are.
- **A chat link.** Every website chat inbox also has a full-page chat at its own address, for emails, social bios and QR codes on receipts.

Your [help center](/docs/help-center) shows the chat too, using your oldest website chat inbox that's turned on, so there's nothing to install there.

## Pick your platform {#platforms}

:::cards cols=3
- icon:brand-html5 [HTML](/docs/chat/platforms/html): Any site you edit yourself, from static pages to Django, Rails or Laravel templates.
- icon:brand-wordpress [WordPress](/docs/chat/platforms/wordpress): The WPCode plugin, or a few lines in your theme.
- icon:shopping-bag [Shopify](/docs/chat/platforms/shopify): Your theme's `theme.liquid` file.
- icon:brand-webflow [Webflow](/docs/chat/platforms/webflow): Footer code in your site settings.
- icon:brand-wix [Wix](/docs/chat/platforms/wix): Custom code in your site's dashboard.
- icon:square [Squarespace](/docs/chat/platforms/squarespace): The Code Injection panel.
- icon:brand-google [Google Tag Manager](/docs/chat/platforms/google-tag-manager): A Custom HTML tag on all pages.
- icon:brand-nextjs [Next.js](/docs/chat/platforms/nextjs): `next/script` in your root layout.
- icon:brand-react [React](/docs/chat/platforms/react): Your `index.html`, plus hooks for signed-in users and unread counts.
- icon:brand-vue [Vue and Nuxt](/docs/chat/platforms/vue): Your `index.html` or `nuxt.config.ts`, plus composables.
:::

## How it works {#how-it-works}

The snippet loads `widget.js` from your RelayDesk address, along with your inbox's widget key. The script adds the button to your page inside its own shadow root, so your styles can't change the chat and the chat's styles can't leak into your page. The chat window itself is a page on your RelayDesk address, shown in a frame. It loads the first time a visitor points at the button or opens the chat, so it costs nothing on pages where nobody uses it. Visitors who have chatted before get it straight away, so new replies reach them.

A workspace can have several website chat inboxes, for example one per brand or country. Each has its own widget key, look, allowed websites and team.

## Go further {#go-further}

:::cards
- icon:id-badge-2 [Identity verification](/docs/chat/identity-verification): Your server vouches for signed-in customers, so their chats follow them between devices.
- icon:app-window [Single-page apps](/docs/chat/single-page-apps): Route changes, signing in and out, and hiding the chat on some routes.
- icon:shield [Security and privacy](/docs/chat/security): What the widget key allows, what visitors can see, and the limits that keep spam out.
- icon:tool [Troubleshooting](/docs/chat/troubleshooting): Every console message the chat writes, and what to do about it.
:::
