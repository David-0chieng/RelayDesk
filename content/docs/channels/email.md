---
title: Email
description: Connect your support address so emails become conversations and your replies go back in the same thread. Receive over IMAP or from a forwarding service, and send through your own mail server.
keywords: smtp, imap, gmail, google workspace, microsoft 365, outlook, forwarding, postmark, mailgun, sendgrid, cloudflare email routing, threading, signature, auto-reply
---

An email inbox connects an address your customers already write to, like `support@mlimacoffee.example`. Each new email becomes a conversation, and your replies go out from the same address through your own mail server, threaded so the customer's mail app keeps one conversation.

RelayDesk needs two things from your mail provider:

- **Sending** always goes through your provider's SMTP server, signed in with the mailbox's password or an app password.
- **Receiving** works one of two ways. With **IMAP**, RelayDesk checks the mailbox for new mail. With a **forwarding service**, every email is posted to RelayDesk as it arrives.

## Before you start

Have the address's SMTP settings ready (server, port, username and password), and its IMAP settings if you'll receive over IMAP. For the common providers:

:::tabs
### Google

For Gmail and Google Workspace. Google doesn't let mail apps sign in with your normal password: turn on 2-Step Verification for the account, then create an app password and use it in RelayDesk.

- **Sending (SMTP)**: server `smtp.gmail.com`, port `465`, with **SSL from the start** on.
- **Receiving (IMAP)**: server `imap.gmail.com`, port `993`.

App passwords aren't offered for accounts that only use security keys or Advanced Protection, and a Google Workspace admin can turn them off. In those cases, receive through a forwarding service and ask your admin about sending.

### Microsoft

For Microsoft 365 and Outlook.com. Microsoft no longer accepts passwords over IMAP, so receive Microsoft mail through a forwarding service, with **Fetch new mail over IMAP** turned off.

For sending, Microsoft 365 accepts a password at `smtp.office365.com`, port `587`, only when your Microsoft 365 admin allows authenticated SMTP for the mailbox. Microsoft plans to turn that off by default at the end of December 2026. Personal Outlook.com accounts don't accept passwords from mail apps at all.

### Other providers

Look up your provider's SMTP and IMAP settings. Use port `465` with **SSL from the start** on, or port `587` with it off (the connection is upgraded to TLS before signing in). RelayDesk connects to IMAP over SSL/TLS, usually on port `993`.
:::

## Connect the inbox

:::steps
### Add an email inbox

Go to **Settings → Inboxes → Add an inbox** and choose **Email**.

### Fill in the address and sending details

| Field | What to enter |
| --- | --- |
| **Inbox name** | What your team sees, like "Support email". |
| **Support email address** | The address customers write to and see on your replies. |
| **Sender name** | Optional. The name on your replies, like "Mlima Coffee Support". If you leave it empty, the inbox name is used. |
| **Sending (SMTP)** | **Server**, **Port** (587 unless you change it), **Username** (leave empty to use the support address) and **Password**. Turn on **SSL from the start (port 465)** when you use port 465. |
| **Signature** | Optional, up to 2,000 characters. Added below every reply. |

### Choose how mail comes in

**Fetch new mail over IMAP** is on to start with. Fill in its **Server**, **Port** and **Folder** (`INBOX` unless you want another folder). Leave **Username** empty to sign in with the SMTP username (or the support address, if that's empty too), and **Password** empty to use the SMTP password.

To use a forwarding service instead, turn **Fetch new mail over IMAP** off. You'll get the address to forward to after the next step.

### Check and connect

Choose **Check and connect**. RelayDesk signs in to your SMTP server, and to your IMAP server if it's on, before it saves anything. If a sign-in fails you'll see why, for example "Couldn't sign in to the SMTP server: Invalid login".

### Send yourself a test

Email the support address from another account. With IMAP, the conversation appears within about a minute; with forwarding, as soon as the service passes it on. Reply to it, and check the reply arrives in the same thread.
:::

## Receiving with IMAP

RelayDesk checks the folder about once a minute, in the background, and imports up to 200 new emails each time. It only reads the mailbox: messages stay where they are, and aren't marked as read, moved or deleted.

Only mail that arrives after you connect is imported. Earlier emails stay in your mailbox and don't become conversations.

If a check fails, the inbox shows **Needs attention** with the reason, like "Couldn't check for new email: …", until the next check works.

> [!NOTE]
> Background work, email checks included, runs while someone on your team has RelayDesk open or a visitor has your website chat open, and on a schedule. On a self-hosted RelayDesk the schedule is yours to set; see [Self-hosting](/docs/self-hosting).

## Receiving with a forwarding service {#forwarding}

After you save the inbox, its page shows a **Receiving email** card with an address labelled **Inbound webhook (raw MIME or Postmark JSON)**. Have your email service post each incoming email there.

> [!WARNING]
> Keep the inbound address private. Anyone who has it can add email to this inbox.

RelayDesk needs the whole raw message, with every header, so it can thread replies and keep attachments. Set up your service like this:

| Service | How to set it up |
| --- | --- |
| **Postmark** | Set the server's inbound webhook URL to your inbound address, and turn on **Include raw email content in JSON payload**. |
| **Mailgun** | Create a route that forwards to your inbound address with `?mime` added to the end. Mailgun posts the whole message in a `body-mime` field when the URL ends in `mime`. |
| **SendGrid Inbound Parse** | Set the **Destination URL** to your inbound address and tick **POST the raw, full MIME message**. |
| **Cloudflare Email Routing** | Route the address to an Email Worker that posts the raw message, like the one below. |
| **Anything else** | Post the raw message as the request body with `Content-Type: message/rfc822`, or as a form field named `email`, `body-mime` or `raw`. |

A Cloudflare Email Worker only needs a few lines. Store your inbound address as the Worker variable `RELAYDESK_INBOUND_URL`:

```js title="JavaScript"
export default {
  async email(message, env) {
    const raw = await new Response(message.raw).arrayBuffer()
    const response = await fetch(env.RELAYDESK_INBOUND_URL, {
      method: "POST",
      headers: { "Content-Type": "message/rfc822" },
      body: raw,
    })
    // Tell the sender it bounced, rather than losing the email quietly.
    if (!response.ok) message.setReject(`Support is unavailable (${response.status})`)
  },
}
```

### What the inbound address answers {#inbound-responses}

| Status | Body | Meaning |
| --- | --- | --- |
| `200` | `{"status": "ingested", "conversationId": "…"}` | Added to a new or existing conversation. |
| `200` | `{"status": "duplicate", "conversationId": "…"}` | Already received, so ignored. Retries are safe. |
| `200` | `{"status": "ignored", "reason": "…"}` | An automatic reply, a bounce, mail from your own address, or the inbox is turned off. |
| `400` | `{"error": "Empty message"}` | The request had no message in it. |
| `404` | `{"error": "Not found"}` | The address is wrong, or isn't an email inbox. |
| `422` | `{"error": "…"}` | The raw message is missing: Postmark's raw content is off, or the form has no `email` or `body-mime` field. |
| `500` | `{"error": "Couldn't process this message"}` | Something went wrong on our side. Let your service retry. |

## How emails become conversations {#threading}

- **A new email** starts a new conversation, named after its subject without "Re:" or "Fwd:" in front, or "(no subject)". This happens even if the same customer already has an open conversation.
- **A reply to one of your emails** joins the conversation it answers. RelayDesk recognizes it from the reply's `In-Reply-To` and `References` headers. A reply to a resolved conversation reopens it, unless the conversation is muted. A reply from someone else, like a colleague the customer copied, goes into a conversation of their own.
- **The same email twice**, say from a retry, is only added once.

The customer's name and address come from the email's **From** line, and a customer who already has that email address is matched to the same profile. People in **Cc** on the first email are copied on your replies too, and each email in the conversation shows who it was from and who was copied.

The conversation shows only the new part of each email, without the quoted thread below it. For an email sent as HTML, choose **Show original email**, or **Show full email (with quoted text)**, to see it as it was sent. It opens with scripts off and remote images blocked, so senders can't tell when you've read it; choose **Show images** to load them.

Attachments come in with the email. Each email's text is kept up to 50,000 characters.

## Replying by email

Your reply goes from your support address, with the **Sender name** on it, and is threaded under the customer's last email with the subject "Re: …". The signature is added below the reply, and files you attach go as email attachments.

Replies are sent as plain text, with a simple HTML copy that keeps your paragraphs and line breaks. In an email conversation, [[Enter]] adds a new line, and [[Ctrl]]+[[Enter]] (or [[⌘]]+[[Enter]] on a Mac) sends.

To email a customer first, choose **New conversation**, pick the email inbox in **From**, and fill in **To**, **Subject** and **Message**. The conversation is assigned to you, and the customer's reply comes back to it. With the API, see [Start a conversation](/docs/api/conversations/create).

> [!TIP]
> Each email RelayDesk sends has an `X-RelayDesk-Conversation` header with the conversation number, for mail filters and logs.

If the mail server refuses a reply, it's marked **Not delivered** with the server's answer, like "The mail server refused the message: …", and a **Retry** button.

## Automatic replies, bounces and loops {#loops}

Two automatic systems emailing each other can go on forever. RelayDesk ignores incoming mail that is:

- marked as automatic, with an `Auto-Submitted` header (other than `no`), `X-Autoreply`, `X-Autorespond` or `X-Auto-Response-Suppress: All`;
- bulk or junk mail, with `Precedence: bulk`, `junk` or `auto_reply`;
- from `mailer-daemon@`, `postmaster@`, `noreply@` or `no-reply@` addresses;
- from the inbox's own support address.

Out-of-office replies and bounces therefore never open conversations. On your side, the [away message](/docs/automation/business-hours) goes to a conversation at most once every 12 hours, and the greeting only to new conversations.

## Troubleshooting

:::accordion "Couldn't sign in to the SMTP server" or "the IMAP server"
Check the server, port and password, and that **SSL from the start (port 465)** matches the port: on for 465, off for 587. For Gmail, use an app password rather than your Google password. For Microsoft 365, authenticated SMTP has to be allowed for the mailbox, and IMAP needs to be off.
:::

:::accordion No new email is arriving over IMAP
Only email that arrived after you connected is imported. Check that **Folder** is the folder new mail lands in, and look for **Needs attention** on the inbox in **Settings → Inboxes**. Email is checked in the background, so it can take a minute or two.
:::

:::accordion A customer's reply started a new conversation
They probably wrote a new email instead of replying, or their mail app dropped the reply headers. Both conversations are on the same customer profile, under **Previous conversations**. Answer in one and resolve the other.
:::

:::accordion Replies go to the customer's spam folder
RelayDesk sends through your own SMTP server, so your provider's SPF and DKIM settings for the domain apply. Make sure the support address's domain is set up for sending with your provider, and that the address in **Support email address** is one your SMTP account is allowed to send from.
:::

:::accordion The forwarding service shows a 422 error
The service isn't sending the raw message. For Postmark, turn on **Include raw email content in JSON payload**; for SendGrid, **POST the raw, full MIME message**; for Mailgun, make the URL end in `mime`.
:::
