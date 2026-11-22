---
title: Saved replies
description: Write the answers your team sends every day once, then drop them into any reply with a slash, with the customer's name and other details filled in.
keywords: canned responses, snippets, templates, shortcuts, variables, placeholders, pinned replies, quick replies, slash
---

A saved reply is an answer your team sends often, with a short code to find it. At Mlima Coffee, `/delivery-times` explains delivery days and prices, and `/hi` greets the customer by name. Type `/` in a reply, pick one, and its text drops into the reply box with the details filled in, ready to edit before you send.

Some help desks call these canned responses. They only ever insert text; to send a reply and change the conversation in one click, use a [macro](/docs/inbox/macros).

## Create a saved reply

Admins create and edit saved replies for the whole team, in **Settings → Saved replies**. Everyone can use them.

:::steps
### Choose New reply

Go to **Settings → Saved replies** and choose **New reply**.

### Pick a short code

The **Short code** is what people type after `/`, like `delivery-times`. Use lowercase letters, numbers, dashes and underscores, up to 40 characters; anything else turns into a dash as you type. Each short code can be used once: if it's taken, you'll see "“/delivery-times” is already used."

### Write the reply

Write the **Reply**, up to 5,000 characters. The buttons under it add [variables](#variables), like `{{contact.first_name}}`, at the end of your text.

```text
Hi {{contact.first_name | there}}, thanks for getting in touch! Give me a moment to look into this.
```

### Pin it, if you send it all the time

Turn on **Pin under the reply box** to show the reply as a one-tap button under every reply box. Up to three pinned replies show there.
:::

The list in **Settings → Saved replies** shows every reply with its short code, a pin on pinned ones, and a search box to find one. Editing a saved reply changes it for everyone straight away; deleting it removes it from everyone's list.

## Use a saved reply

There are three ways to insert one:

| How | What happens |
| --- | --- |
| Type `/` | At the start of the reply, or after a space, type `/` and part of the short code or the text. A list of up to 8 matches appears: pick one with the arrow keys and [[Enter]] or [[Tab]], or click it. The reply replaces what you typed after `/`. |
| The lightning button | Inside the reply box, choose **Saved replies**, search, and click one. It's added after whatever you've written. |
| The buttons under the reply box | Your pinned replies, or the first three saved replies if none are pinned, each showing the first line of its text. Click one to add it. |

Whichever way, the text is only inserted: read it, change what you need, then send. Saved replies work in private notes too, through `/` and the lightning button.

## Variables {#variables}

Variables are filled in with the details of the conversation you're replying in, and the teammate sending it.

| Variable | Becomes | Example |
| --- | --- | --- |
| `{{contact.name}}` | The customer's name | Amina Hassan |
| `{{contact.first_name}}` | The first word of their name | Amina |
| `{{contact.last_name}}` | The rest of their name | Hassan |
| `{{contact.email}}` | Their email address | `amina@example.com` |
| `{{contact.phone}}` | Their phone number | +254712345678 |
| `{{agent.name}}` | Your name | Faith Njeri |
| `{{agent.first_name}}` | Your first name | Faith |
| `{{agent.email}}` | Your email address | `faith@mlimacoffee.example` |
| `{{conversation.id}}` | The conversation's number | 42 |
| `{{inbox.name}}` | The inbox's name | Support email |

### Fallbacks

Add a fallback after a `|` for when a value is empty: `{{contact.first_name | there}}` becomes "there" when RelayDesk doesn't know the customer's name. Quotes around the fallback are dropped, so `{{contact.first_name | "there"}}` works too.

A variable with no value and no fallback stays in the text exactly as you wrote it, like `{{contact.phone}}`, so check the reply before you send it.

> [!NOTE]
> In the reply box, a customer with no name goes by their email address, their phone number, or "Visitor", in that order, and that's what `{{contact.name}}` and `{{contact.first_name}}` become. So for an anonymous chat visitor, `Hi {{contact.first_name | there}}` gives "Hi Visitor". Macros see the empty name and use the fallback.

## Write replies that work everywhere

- Saved replies are plain text. Line breaks are kept and links become clickable, with no other formatting.
- The same reply goes out on every channel, so keep it within the shortest limit you use: Instagram takes about 1,000 bytes of text per message, WhatsApp 4,096 characters.
- Don't put anything in a saved reply that only fits one channel, like "reply to this email", unless its short code says so.
