---
title: Security and privacy
sidebarTitle: Security
description: What the public widget key allows and what it doesn't, what visitors can see, what the chat records about them, and the limits that keep spam and abuse out.
keywords: security, privacy, widget key, public key, visitor token, local storage, cookies, allowed websites, rate limits, spam, block, attachments, file uploads, csp
---

The website chat runs on pages anyone can open, so it's built on the assumption that everything in your page is public. This page explains what that means for your widget key, your visitors and your team.

## Three kinds of key {#keys}

The website chat uses a public key. Two other keys, which must stay secret, do different jobs:

| | Widget key | Identity key | API key |
| --- | --- | --- | --- |
| What it looks like | 24 characters, in your snippet | 43 characters | Starts with `rdk_` |
| Where it belongs | Your web pages | Your server only | Your server only |
| What it allows | Loading your chat and starting conversations as a new visitor | Vouching for signed-in visitors ([identity verification](/docs/chat/identity-verification)) | Reading and changing your data through the [API](/docs/api/authentication) |
| If someone copies it | Nothing to do: it's public | **Make a new key** in the inbox's **Identity verification** card | Revoke it in **Settings → API & webhooks** |

With your widget key, anyone can see your chat's color, position and wording, and write to you as a new visitor. They can't read anyone else's conversations, see your team's notes, change your settings or use the API.

An inbox's widget key is set when the inbox is created and doesn't change. To stop a key working, turn the inbox off (**Inbox is on** in its settings): the chat disappears from every site using that key. To start over with a new key, add another website chat inbox.

## How visitors are remembered {#visitor-tokens}

The first time a visitor loads the chat, RelayDesk gives them a visitor token, signed by your RelayDesk server so it can't be forged or changed into someone else's. Their browser keeps it in your site's local storage, under `relaydesk:` followed by your widget key. The chat sets no cookies.

- Everything the visitor can see is tied to that token, so two browsers never see each other's chats.
- A guest's token doesn't expire. Clearing the browser's data for your site starts them over as a new visitor, and so does [`RelayDesk.shutdown()`](/docs/chat/javascript-api#shutdown).
- A [signed-in visitor's](/docs/chat/identity-verification) session lasts only while your site keeps vouching for the same user. A page without them, or a new identity key, ends it.
- The [chat link](/docs/chat/customize#chat-link) keeps its own token, on your RelayDesk address.
- Your page's own scripts, and browser extensions allowed on your site, can read local storage, so they can read the token too. Treat it like the rest of a visitor's session on your site.

On a self-hosted RelayDesk, visitor tokens are signed with `APP_SECRET`. Changing it ends every visitor's session: guests start over with an empty chat.

## What visitors can see {#what-visitors-see}

A visitor sees their own most recent conversation, up to its latest 100 messages, and new messages as they arrive. Replies show the teammate's first name and photo; automatic messages, and replies sent through the API without a teammate, show as "Support". Messages appear as plain text with clickable links. The chat never renders HTML from a message.

They never see private notes, activity like assignments, status changes and labels, or anything about other customers. Around the conversation, the chat shows your workspace name, up to three teammates' first names and photos, if you're open now and when you'll be back, and your survey question.

## What your team sees about visitors {#what-your-team-sees}

With each conversation, RelayDesk keeps what the visitor wrote and sent, the name and email they gave (if any), and where they were:

- the address and title of the page they started the conversation from, shown as **Page** in the conversation details;
- the page that sent them to your site (the referrer), in the conversation's `meta` in the [API](/docs/api/conversations);
- their browser, summarized as something like "Chrome on macOS", not the full browser string.

Your team also sees when a visitor is typing (not what they're typing), and when they've read your replies. IP addresses aren't saved with conversations or customers.

Names and emails typed into the chat aren't verified. RelayDesk never adds a visitor's conversation to an existing customer because the email matches: each visitor gets their own customer profile, which your team can merge. Only [identity verification](/docs/chat/identity-verification) links a visitor to a customer automatically, by your own user ID.

## Allowed websites {#allowed-websites}

[Allowed websites](/docs/chat/install#allowed-websites) stops other websites from running your chat. On a site that isn't on the list, the chat window says "Chat isn't turned on for this website." and no conversation can start.

It's a check on the website a visitor's browser reports, not a lock. Your chat link works everywhere, and a program can call the chat's API without going through a website at all. To limit who can write, use **Only signed-in visitors can chat** in [identity verification](/docs/chat/identity-verification#signed-in-only).

## Limits on spam and abuse {#limits}

The chat's API limits how fast each visitor, and each network (IP address), can act. Every limit resets after its window:

| What | Limit | What the visitor sees |
| --- | --- | --- |
| Starting new chats | 60 an hour per network | "Too many new chats from this network. Try again later." |
| Sending messages | 20 a minute per visitor, 80 per network | "You're sending messages very quickly. Wait a moment and try again." |
| Uploading files | 6 a minute per visitor, 24 per network | The same message, on the file |
| Saving a name or email | 10 a minute per visitor, 40 per network | The same message |
| Rating a conversation | 10 a minute per visitor, 40 per network | The same message |

New-chat limits count new visitors only, so returning visitors aren't affected. A message can be up to 5,000 characters.

When someone abuses the chat, choose **Block customer** in their conversation's details panel, and resolve the conversation. Their messages are still saved after that, but they don't reopen a resolved conversation, new conversations start out resolved, and nobody is notified. They get no greeting, away message, survey or reply email, and the visitor isn't told.

## Attachments {#attachments}

Visitors can attach files once they've sent their first message, up to five per message and 4 MB each. The chat accepts:

- images: PNG, JPEG, GIF and WebP;
- PDFs, plain text and CSV files;
- Word, Excel and PowerPoint documents;
- audio (MP3, M4A, AAC, Ogg, WebM and WAV) and video (MP4, QuickTime and WebM).

The file picker offers only these. A file over 4 MB is refused before it uploads, with "Too large (4 MB max)", and a pasted file of another type with "You can send images, PDFs, text and CSV files, Word, Excel and PowerPoint documents, audio, and MP4, MOV or WebM videos." Files are served from links that can't be guessed, with a policy that stops them running scripts on your RelayDesk address. Anyone who has a file's link can open it, so treat links like the files themselves.

## The chat and your page {#isolation}

The chat window is a page on your RelayDesk address, in a frame, and the button sits in its own shadow root. Your page's styles and scripts can't reach inside the window, and the conversation stays there.

The script on your page and the chat window talk through the browser's messaging, and each side checks where messages come from: the script only listens to the chat window, and the window only to the page that loaded it. Your page learns only the unread count and, for the preview beside the button, the newest unread reply (its first 180 characters, with the teammate's first name and photo).

RelayDesk lets any website show the chat window in a frame, and nothing else of RelayDesk. If your site has a Content Security Policy, it needs to allow your RelayDesk address: see [Content Security Policy](/docs/chat/install#content-security-policy).
