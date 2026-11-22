---
title: Self-hosting
description: Run RelayDesk on your own Vercel project and Postgres database, with file storage, scheduled background work, email and Meta channels.
keywords: deploy, install, vercel, neon, postgres, blob storage, cron, smtp, hosting, operations
---

RelayDesk is a single Next.js app with a Postgres database. One deployment serves everything: the dashboard, the website chat, the public help center, the REST API, incoming webhooks from Meta and email services, and these docs. It's set up for [Vercel](https://vercel.com), and these pages describe running it there.

## How it fits together {#architecture}

| Part | What it does |
| --- | --- |
| **Next.js app** | Pages, the dashboard's API (`/api/app`, signed-in teammates), the public API (`/api/v1`, API keys), the website chat (`/widget.js` and `/widget`), the help center (`/help`), survey pages (`/survey`) and incoming webhooks (`/api/webhooks`). |
| **Postgres** | Everything: workspaces, conversations, customers, settings, and the event log that live updates are read from. |
| **Live updates** | Open dashboards and chat windows keep a connection open (Server-Sent Events) and read new events from Postgres, so updates reach every server instance without a separate message service. |
| **File storage** | A private [Vercel Blob](https://vercel.com/docs/vercel-blob) store when one is connected; otherwise Postgres. |
| **Background work** | A short job per workspace that wakes snoozed conversations, checks SLA targets, auto-resolves, fetches email, retries webhooks and sends chat follow-up emails. See [Background work](#background-work). |
| **Email** | Each email inbox sends through its own SMTP server. RelayDesk's own emails, like invites, use the server's `SMTP_URL`. |

## Deploy to Vercel {#deploy}

:::steps
### Import the repository

In Vercel, create a project from your copy of the RelayDesk repository. The defaults for a Next.js project are right.

### Add a Postgres database

Add Postgres from the Vercel Marketplace; Neon works well. Connecting it to the project sets `DATABASE_URL`, and a direct connection like `DATABASE_URL_UNPOOLED` that RelayDesk uses for migrations.

### Add the two secrets

In the project's environment variables, add `APP_SECRET` and `CRON_SECRET`, each a long random value:

```bash
openssl rand -base64 32   # APP_SECRET
openssl rand -base64 24   # CRON_SECRET
```

Set `APP_SECRET` once and keep it: it encrypts saved channel credentials. See [`APP_SECRET`](/docs/self-hosting/environment#app-secret).

### Add what else you need

Email (`SMTP_URL`, `MAIL_FROM`), a Blob store for files, and `DEMO_ACCOUNTS=off` if this RelayDesk is only for your team. Every variable is on [Environment variables](/docs/self-hosting/environment).

### Deploy the project

The project's `vercel-build` script applies database migrations, then builds. When it's live, open your address, choose **Get Started** and create your workspace. You're its first admin.
:::

`APP_URL` is optional on Vercel: RelayDesk uses your production domain. Set it when you serve RelayDesk from a custom domain, since it goes into emails, webhook URLs, the website chat snippet and every example in these docs.

## Background work {#background-work}

Some things happen on a timer rather than when someone clicks: snoozed conversations waking up, [SLA](/docs/automation/sla-policies) breach alerts, [auto-resolve](/docs/automation/auto-resolve), fetching email over IMAP, renewing [Instagram](/docs/channels/instagram#token) access tokens, retrying [webhooks](/docs/webhooks#retries), emailing website chat replies a visitor hasn't seen, and clearing out old API logs. RelayDesk does these in a short **tick** for each workspace, which runs:

- **While anyone is online.** Every open dashboard, and every website chat window with a conversation in it, checks every 20 seconds. A lock in the database makes sure each workspace's tick runs at most about once a minute, on one server.
- **After activity.** A request to the [API](/docs/api) and a message arriving from WhatsApp, Messenger, Instagram or an email forwarding service each start a tick once the request is answered, if one is due.
- **From the scheduled job**, `GET /api/cron/tick`, which runs the tick for every workspace that hasn't had one in the last minute, then clears out old records. See [Privacy](/docs/workspace/privacy#retention) for what it removes.

`vercel.json` schedules the job once a day, at 06:00 UTC, because that's what Vercel's Hobby plan allows. On a Pro plan, change it to every minute so background work also happens when nobody has RelayDesk open:

```json title="vercel.json"
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [{ "path": "/api/cron/tick", "schedule": "* * * * *" }]
}
```

Vercel sends `CRON_SECRET` with each run. To use another scheduler instead, call the same address with it:

```bash
curl {{BASE_URL}}/api/cron/tick -H "Authorization: Bearer $CRON_SECRET"
```

It answers with how many workspaces it saw and ran, and how long it took: `{"workspaces":12,"ran":12,"ms":840}`. Without the right header, or with no `CRON_SECRET` set, it answers `401 Unauthorized`.

> [!IMPORTANT]
> With the daily schedule and nobody online overnight, snoozed conversations wake, SLA alerts fire and email is fetched over IMAP only when someone next opens RelayDesk or the job runs. If your team relies on any of these out of hours, run the job every minute.

## Files {#files}

Without a Blob store, attachments, photos and help center images are kept in Postgres, and any single file over 4 MB can't be stored, so larger attachments that customers send are left off their messages.

To use Vercel Blob, create a **private** Blob store and connect it to the project. Vercel adds `BLOB_STORE_ID` (with its own short-lived token) or, if you ask for one, `BLOB_READ_WRITE_TOKEN`; RelayDesk works with either. Files are then stored under `workspaces/<workspace ID>/` in the store, and always served through RelayDesk's [signed links](/docs/workspace/security#files), never straight from Blob. Files saved before you connect the store stay in Postgres.

## Email {#email}

There are two kinds of email, set up separately:

- **Your support inboxes.** Each email inbox sends replies through its own SMTP account and receives mail either over IMAP (checked on every tick) or from an inbound-mail service posting to the inbox's own address. You set these up in **Settings → Inboxes**. See [Email](/docs/channels/email).
- **RelayDesk's own emails**: invitations, password reset links, email notifications for teammates who turn them on, and emails to website chat visitors who left an address and missed a reply. These use `SMTP_URL` and `MAIL_FROM`. Without them, admins get invite and reset links to pass on themselves, and the other emails aren't sent. See [Email settings](/docs/self-hosting/environment#email).

## WhatsApp, Messenger and Instagram {#meta}

These channels connect through an app you create in [Meta for Developers](https://developers.facebook.com/). Each inbox you add in **Settings → Inboxes** checks your credentials with Meta before saving them, stores them encrypted, and then shows the callback URL (`{{BASE_URL}}/api/webhooks/meta/…`) and verify token to paste into your app's webhook settings. RelayDesk checks every delivery against your app's secret.

Meta may need to review your app before its permissions work for people outside your app's roles, and asks for a privacy policy URL when it does. The step-by-step guides say what each channel needs: [WhatsApp](/docs/channels/whatsapp), [Messenger](/docs/channels/messenger) and [Instagram](/docs/channels/instagram).

## Run it on your computer {#local}

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

The first run creates `.env.local` with fresh secrets, starts a local Postgres on port 54329 (data in `.data/postgres`, no Docker needed), applies the migrations and starts the app at `http://localhost:3000`. [[Ctrl]]+[[C]] stops both.

To use another Postgres, set `DATABASE_URL` in `.env.local`; `npm run dev` then only migrates it and starts the app. `npm run db:migrate` applies migrations on its own, and `npm run dev:next` runs plain `next dev`.

## Before you launch {#checklist}

- [ ] Set `DEMO_ACCOUNTS=off` unless you want the public [demo](/docs/self-hosting/demo) on your deployment.
- [ ] Set `APP_URL` if you use a custom domain, and check that the website chat snippet in **Settings → Inboxes** shows it.
- [ ] Set up `SMTP_URL`, or plan to hand out invite links yourself.
- [ ] Connect a private Blob store if customers will send files over 4 MB.
- [ ] Decide how often background work must run, and change the schedule if needed.
- [ ] Send a test from every channel you connect, and choose **Send test** for every webhook in **Settings → API & webhooks**.
- [ ] Add a privacy policy page, which Meta asks for, and check the placeholder prices on the marketing page.

## Related

:::cards
- icon:variable [Environment variables](/docs/self-hosting/environment): Every setting the server reads.
- icon:app-window [Demo workspace](/docs/self-hosting/demo): The Mlima Coffee sample, and how to turn it off.
- icon:shield-lock [Security](/docs/workspace/security): What's encrypted, hashed and signed.
- icon:plug [Channels](/docs/channels): Connect website chat, email, WhatsApp, Messenger and Instagram.
:::
