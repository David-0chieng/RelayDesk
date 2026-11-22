---
title: Reply to customers
sidebarTitle: Replies and notes
description: Write replies and private notes, mention teammates, attach files, drop in saved replies and help articles, and know exactly what the customer receives on each channel.
keywords: composer, reply box, private note, internal note, mention, attachments, emoji, send and resolve, drafts, typing, help article
---

The reply box sits under every conversation. It has two tabs: **Reply**, which goes to the customer, and **Private note**, which only your team sees. At the right of the tabs, it says where your words are going: "To" and the customer's address for an email, "To Amina Hassan" in a chat, or "Only your team can see this" for a note.

![The reply box on the Private note tab, with the list of teammates that opens after typing @](/docs/inbox-reply-box.webp)

## Send a reply

Write your reply and send it:

- In website chat, WhatsApp, Messenger and Instagram, [[Enter]] sends and [[Shift]]+[[Enter]] starts a new line.
- In email, [[Enter]] starts a new line, because emails often have several paragraphs.
- [[Ctrl]]+[[Enter]] (or [[⌘]]+[[Enter]] on a Mac) sends on every channel.

[[Alt]]+[[L]] jumps to the reply box from anywhere in the conversation. The hint under the reply box shows the keys for the channel you're in.

Your reply appears in the conversation straight away with a clock icon while it's sending, then ticks as the channel reports it sent, delivered and read. If it can't be delivered, it turns red with the reason and a **Retry** button. A reply can be up to 20,000 characters.

If nobody is assigned when you reply, the conversation is assigned to you, and the activity says so: "Baraka Otieno self-assigned this conversation".

Replies are plain text. Line breaks are kept and links become clickable, but there's no bold, italics or other formatting.

### Send and resolve

The arrow next to **Send** offers **Send and resolve** and **Send and mark as pending**. Use them when your reply is the last word ("Your order is on the 2pm delivery run") or when you're waiting for the customer ("Could you send a photo of the torn bag?"). Both send the reply first and then change the status.

### Drafts

What you type is saved as you go, separately for each conversation, so you can switch to another conversation and come back to your draft. Drafts are kept in your browser, so a teammate doesn't see them and they don't follow you to another computer. Sending clears the draft.

## Private notes and mentions {#notes}

Choose **Private note**, or press [[Alt]]+[[P]], to write something only your team sees. The reply box turns yellow, and so does the note in the conversation, labelled **Private note** with your name.

Notes never reach the customer, on any channel. They're for context ("Customer called, wants the Kirinyaga beans instead"), handovers, and asking for help. Notes don't count as replying for response times or SLA targets, and you can add them even when a reply window has closed.

To bring a teammate in, type `@` in a note and start their name. Pick them from the list with the arrow keys and [[Enter]] or [[Tab]], or click. The name is highlighted in the note, and they get a notification, "Wanjiru Kamau mentioned you in #42", if they have mention notifications on. The conversation also appears in their **Mentions** view.

Mentions only work in notes. In a reply, `@` is plain text.

## Attach files

Choose the paperclip, or paste files into the reply box. You can attach up to 10 files of up to 4 MB each to one reply or note. Each file shows its progress; a file that's too large shows "Over 4 MB" and isn't sent. Remove a file with its **×** before sending.

How the file reaches the customer depends on the channel; see the table [below](#what-customers-see).

## Emoji, saved replies and help articles

The buttons inside the reply box add things at the cursor:

| Button | What it does |
| --- | --- |
| Smiley face, **Insert emoji** | A choice of 16 common emoji: 👋 🙏 😊 👍 🙌 🎉 ✅ ❤️ 😅 🤝 ⏳ 📦 💳 🔒 📞 ✨ |
| Book, **Link a help article** | Search your published help center articles and insert one as "Title: link". See [Help center articles](/docs/help-center/articles). |
| Lightning, **Saved replies** | Search your team's saved replies and insert one, with the customer's name filled in. Shown once your team has saved replies. |

Typing `/` at the start of the reply, or after a space, opens the saved replies list too, and up to three of them sit under the reply box as one-tap buttons. See [Saved replies](/docs/inbox/saved-replies).

## When you can't reply

On WhatsApp, Messenger and Instagram, replies are only accepted for a while after the customer's last message. When that window has closed, the reply box explains why and says "Replies are paused for this conversation". You can still write private notes. On WhatsApp, choose **Send a template** to reach the customer; on Messenger and Instagram, wait for the customer to write again. See [Reply windows](/docs/channels#reply-windows).

## What customers see {#what-customers-see}

| Channel | The customer gets |
| --- | --- |
| **Website chat** | Your reply in their chat window as you send it, with your first name and photo. Images show in the chat, and other files as links. If they've left and gave an email address, unseen replies are emailed to them after 3 minutes. |
| **Email** | An email from your support address and sender name, in the same thread, with the subject "Re: …", your signature below and files attached. People copied on their first email are copied again. |
| **WhatsApp** | A WhatsApp message from your business number. Files go as photos, videos, audio or documents, and your text becomes the caption of the first photo, video or document. Text is limited to 4,096 characters. |
| **Messenger** | A message from your Facebook Page. A reply over 1,900 characters is split into several messages. |
| **Instagram** | A direct message from your account. Instagram accepts up to 1,000 bytes of text, so keep replies short. |

Customers never see private notes, activity lines, labels, priority or who the conversation is assigned to. Outside website chat they don't see your name either, unless you sign off with it, or use `{{agent.first_name}}` in a saved reply.

## Typing and collisions

While you type a reply, teammates who have the same conversation open see "Baraka is replying right now, so check before you answer." above their reply box, and your photo in the conversation's header. A website chat visitor sees that you're typing a reply; nobody outside your team ever sees that you're writing a note.

## With the API

[Reply or add a note](/docs/api/messages/create) posts a reply, or a note with `"private": true`. Send `"status": "resolved"` to send and resolve in one call, and `authorId` to post as a teammate instead of the API key. To mention someone in a note, write `@[Faith Njeri](mention:<teammate ID>)`; webhooks show the mention as plain `@Faith Njeri`.
