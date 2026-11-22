---
title: Security
description: How RelayDesk protects sign-in, sessions, API keys, webhooks and files, what's encrypted or hashed in the database, and the limits that slow down guessing.
keywords: password policy, lockout, sessions, cookies, brute force, rate limit, encryption at rest, hashing, api key security, webhook signatures, file links
---

This page describes what RelayDesk itself does to keep your workspace safe. Where something depends on how RelayDesk is hosted, like database encryption or backups, that's up to whoever runs your installation; see [Self-hosting](/docs/self-hosting).

## Signing in

People sign in with their email address and password. There's no single sign-on or two-step verification.

- **Wrong details get one answer.** A wrong password and an unknown email both get *That email and password don't match. Check them and try again.*, and take the same time to check, so the sign-in page can't be used to find out who has an account.
- **Ten wrong passwords lock the account for 15 minutes.** After the tenth in a row, sign-in is refused even with the right password: *Too many wrong passwords. This account is locked for 15 minutes; you can also reset your password.* Signing in successfully or resetting the password clears the count.
- **Each network address has limits.** Too many attempts from one address get *Too many attempts. Wait a few minutes and try again.*

| Action | Limit per network address |
| --- | --- |
| Signing in | 30 attempts per 15 minutes |
| Creating a workspace | 10 per hour |
| Asking for a password reset link | 5 per 15 minutes |
| Setting a new password with a reset link | 10 per 15 minutes |
| Accepting an invite | 20 per 15 minutes |

Changing your password in **Settings → Profile** is limited to 10 attempts per 15 minutes per person.

## Passwords {#passwords}

- At least 8 characters and at most 256. Any characters work; there are no rules about mixing letters, digits and symbols, so a long phrase is a good choice.
- Stored only as a scrypt hash with a random salt. Nobody, admins included, can see a password.
- **Changing** your password in **Settings → Profile** needs your current one. It keeps you signed in, and doesn't sign out your other devices.
- **Resetting** it, with **Forgot password?** on the sign-in page or a link from an admin, signs you out on every device.

Reset links work once and expire after an hour. **Forgot password?** emails one when this RelayDesk can send email, and never says whether an account exists for the address. Without email, it asks you to get a link from an admin, who makes one with **Reset password** in **Settings → Team members**. See [Reset someone's password](/docs/workspace/team#reset-password).

## Sessions {#sessions}

Signing in sets a session cookie that holds a random token. RelayDesk keeps only a hash of the token, so a copy of the database can't be used to sign in as anyone.

- The cookie is `HttpOnly`, so page scripts can't read it, and `SameSite=Lax`. Over HTTPS it's also `Secure` and named `__Host-rd_session`, which ties it to your RelayDesk's exact address.
- A session lasts 30 days, and is extended while you use RelayDesk. Someone who opens RelayDesk at least once a month stays signed in.
- **Sign out** ends the session on that device. Removing someone from the workspace ends their sessions in it straight away, and a password reset ends all of a person's sessions.
- Changes, like sending a reply or saving a setting, are only accepted from RelayDesk's own pages. A request from another website is refused: *Cross-site requests aren't allowed.*
- Pages can't be shown inside another website's frame, apart from the website chat window, which is built to be.

Which pages and actions each person gets depends on their role. See [Roles](/docs/workspace/team#roles).

## API keys

- A key is `rdk_` followed by 30 random characters and a checksum, so secret-scanning tools can spot a leaked one. See [What keys look like](/docs/api/authentication#key-format).
- RelayDesk stores only a hash of each key, and shows the key once, when it's made. Lists show the start and last four characters.
- Each key has its own permissions (none, read or write, for conversations and for customers), an optional expiry, and the time and address it was last used from.
- Keys can be rolled with a grace period, or revoked. See [Rolling a key](/docs/api/authentication#rolling-keys).
- Each key can make 300 requests a minute. See [Rate limits](/docs/api/rate-limits).
- The API doesn't send the headers browsers need to call it from other websites, so a key in a web page wouldn't work anyway. Keep keys on servers.

Only admins can see and manage keys, in **Settings → API & webhooks**. See [Authentication](/docs/api/authentication#best-practices) for how to keep them safe.

## Webhooks

- Every delivery is signed with HMAC-SHA256 using the webhook's own secret, over the timestamp and the body. Your endpoint can check that it came from RelayDesk, and from the timestamp that it isn't an old delivery sent again. See [Verify signatures](/docs/webhooks/signatures).
- Signing secrets (`whsec_…`) are shown once and stored encrypted. They can be rolled, with an optional 24-hour overlap.
- A webhook's address must be a public `https://` URL. Addresses that resolve to private networks, like `10.x.x.x`, `192.168.x.x` or `127.0.0.1`, are refused when you save the webhook and checked again before every delivery, so a webhook can't be used to reach machines inside your network. Redirects aren't followed.

## Messages from your channels

- **WhatsApp, Messenger and Instagram.** Every delivery from Meta is checked against your app secret before RelayDesk reads it; anything without a valid signature is rejected.
- **Email forwarding.** The inbound address for an email inbox contains a long random token, which is what lets mail in. Keep that address private. See [Email](/docs/channels/email).
- **Website chat.** Visitors get a signed token for their chat, so nobody can read someone else's conversation. With [identity verification](/docs/chat/identity-verification), your website vouches for signed-in customers.

## Files {#files}

Attachments, pictures and help center images are reached through signed links like `/api/files/…?sig=…`. The signature can't be guessed or changed to reach another file, but the link doesn't expire: anyone who has it can open the file. Treat a file's link like the file.

- Images, audio, video, PDFs and plain text open in the browser. Everything else, including HTML and SVG files that could run scripts, is always downloaded instead of shown, and files are served with settings that stop them running anything.
- Files your team or website visitors upload can be up to 4 MB.
- Files are kept in Postgres, or in a private Vercel Blob store when one is connected.

## What's encrypted or hashed {#at-rest}

On top of whatever encryption your database host provides, RelayDesk protects these itself:

| Data | How |
| --- | --- |
| Channel credentials: WhatsApp, Messenger and Instagram tokens and app secrets, email (SMTP and IMAP) passwords, the website chat's identity key | Encrypted with AES-256-GCM |
| Webhook signing secrets | Encrypted with AES-256-GCM |
| Passwords | Hashed with scrypt |
| API keys, session tokens, invite links, password reset links | Hashed with SHA-256 |

The encryption key is derived from the server's `APP_SECRET`, which never leaves the server. Conversations, messages, customer details, notes and files aren't encrypted by RelayDesk itself: they're stored as they are, and rely on your database's and file store's own protection. See [Privacy](/docs/workspace/privacy) for what's kept.

## Related

:::cards
- icon:lock [Privacy](/docs/workspace/privacy): What's stored, for how long, and how to delete it.
- icon:key [Authentication](/docs/api/authentication): Permissions, expiry, rolling and revoking API keys.
- icon:signature [Verify signatures](/docs/webhooks/signatures): Check that webhooks really come from RelayDesk.
- icon:variable [Environment variables](/docs/self-hosting/environment#app-secret): `APP_SECRET` and the other server settings.
:::
