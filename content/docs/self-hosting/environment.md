---
title: Environment variables
description: Every environment variable the RelayDesk server reads, which ones are required, their defaults, and what changing them does.
keywords: env, configuration, .env, .env.local, secrets, database url, app secret, cron secret, smtp, blob token, demo accounts
---

RelayDesk is configured with environment variables. On Vercel, set them in the project's **Settings → Environment Variables** and redeploy; a deployment keeps the values it was built with. Locally, they go in `.env.local`, which `npm run dev` creates for you with fresh secrets.

## Every variable

| Variable | Required | Default | What it's for |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | | The Postgres connection string the app uses. A pooled connection is fine. |
| `POSTGRES_URL` | | | Used instead of `DATABASE_URL` when that isn't set. |
| `DATABASE_URL_UNPOOLED` | | | A direct (non-pooled) connection for migrations. Used first when set. |
| `POSTGRES_URL_NON_POOLING` | | | The same, under another name. Used for migrations when `DATABASE_URL_UNPOOLED` isn't set. |
| `DATABASE_POOL_SIZE` | | `5` on Vercel, `10` elsewhere | Most database connections each server instance opens. |
| `APP_SECRET` | Yes | | At least 32 random characters. The key everything RelayDesk encrypts or signs is derived from. See [below](#app-secret). |
| `CRON_SECRET` | Yes | | Protects the scheduled job at `/api/cron/tick`. Without it, the job always gets `401`. |
| `APP_URL` | | Your Vercel production domain | The public address of this RelayDesk, without a trailing slash. See [below](#app-url). |
| `SMTP_URL` | | | The SMTP server for RelayDesk's own emails. See [Email](#email). |
| `MAIL_FROM` | | `RelayDesk <no-reply@your-host>` | The sender of RelayDesk's own emails. |
| `BLOB_READ_WRITE_TOKEN` | | | A Vercel Blob read-write token. Turns on Blob file storage. |
| `BLOB_STORE_ID` | | | A Vercel Blob store's ID, used with Vercel's own short-lived token. Also turns on Blob file storage. |
| `DEMO_ACCOUNTS` | | On | `off` turns off the public demo workspace. See [Demo workspace](/docs/self-hosting/demo#turn-it-off). |
| `CONTACT_WEBHOOK_URL` | | | Where the marketing site's contact form sends requests, as a JSON `POST`. Without it, requests are only written to the server log. |
| `META_GRAPH_VERSION` | | `v27.0` | The Meta Graph API version for WhatsApp, Messenger and Instagram. |
| `META_GRAPH_URL` | | `https://graph.facebook.com` | Base address of Meta's Graph API, for pointing tests at a mock. |
| `INSTAGRAM_GRAPH_URL` | | `https://graph.instagram.com` | Base address of the Instagram API, for the same purpose. |
| `LOCAL_PG_PORT` | | `54329` | Local development only: the port of the Postgres that `npm run dev` starts. |

Vercel sets a few more itself, which RelayDesk reads: `VERCEL`, `VERCEL_ENV`, `VERCEL_URL` and `VERCEL_PROJECT_PRODUCTION_URL` to work out the default address and database settings, and `VERCEL_OIDC_TOKEN`, which the Blob library pairs with `BLOB_STORE_ID`. `NODE_ENV` is set by Next.js; in production, webhook addresses must be public `https://` URLs.

`RELAYDESK_API_KEY`, `RELAYDESK_WEBHOOK_SECRET` and `RELAYDESK_IDENTITY_KEY` appear in examples throughout these docs. They're for your own servers that talk to RelayDesk, not for RelayDesk itself.

## Database

RelayDesk needs one Postgres database. Adding Postgres to a Vercel project from the Marketplace, Neon for example, sets `DATABASE_URL` and a direct connection that migrations use. Migrations run before every Vercel build, and with `npm run db:migrate`, using the first of `DATABASE_URL_UNPOOLED`, `POSTGRES_URL_NON_POOLING`, `DATABASE_URL` and `POSTGRES_URL` that's set.

If you see *DATABASE_URL is not set*, the app can't find either `DATABASE_URL` or `POSTGRES_URL`.

`DATABASE_POOL_SIZE` limits connections per server instance. Open dashboards don't each hold a database connection: one reader per server instance checks for new events every second and passes them on. The default suits most teams; lower it if your database reaches its connection limit when many instances are running.

## APP_SECRET {#app-secret}

Generate it once, with at least 32 random characters:

```bash
openssl rand -base64 32
```

Without it, or with fewer than 32 characters, RelayDesk stops with *APP_SECRET must be set to a random value of at least 32 characters*.

Keys for different purposes are derived from it, to encrypt channel credentials and webhook signing secrets, and to sign website chat visitors' tokens, file links and survey links. Sign-in sessions don't depend on it.

> [!CAUTION]
> Don't change `APP_SECRET` once RelayDesk is in use. If you do, saved channel credentials and webhook signing secrets can no longer be read, so every WhatsApp, Messenger, Instagram and email inbox has to be connected again, webhooks need new secrets, and identity verification needs a new key. Website chat visitors lose access to their earlier chats, and file and survey links already sent stop working.

## APP_URL {#app-url}

The address customers and teammates use, like `https://help.mlimacoffee.example`. It goes into emails, the website chat snippet, the webhook and callback URLs shown in **Settings → Inboxes**, survey links, file links sent to Meta and by email, and every example in these docs.

When it isn't set, RelayDesk uses `https://` plus Vercel's production domain on production deployments, `https://` plus the deployment's own address on preview deployments, and `http://localhost:3000` elsewhere. Set it when you use a custom domain.

When it starts with `https://`, the session cookie is marked secure and named `__Host-rd_session`; with `http://`, as in local development, it's `rd_session`.

## Email {#email}

`SMTP_URL` is a connection URL with the username and password in it:

```bash title=".env.local"
SMTP_URL=smtps://USER:PASSWORD@smtp.postmarkapp.com:465
MAIL_FROM="Mlima Coffee support <no-reply@mlimacoffee.example>"
```

With it, RelayDesk sends:

- invitations to join a workspace;
- password reset links from **Forgot password?**;
- email notifications to teammates who turn on **Email me too** in **Settings → Notifications**;
- an email to website chat visitors who left an address, when a reply has waited unseen for 3 minutes, with a link back to the chat. It's from your workspace's name, at `MAIL_FROM`'s address.

Without it, admins get invite and reset links to send themselves, and the rest isn't sent. Replies to customers in email inboxes don't use `SMTP_URL`: each inbox has its own SMTP settings. See [Email](/docs/channels/email).

## File storage

Without `BLOB_READ_WRITE_TOKEN` or `BLOB_STORE_ID`, files are stored in Postgres, up to 4 MB each. Connecting a **private** Vercel Blob store to the project adds `BLOB_STORE_ID` (and `BLOB_READ_WRITE_TOKEN` if you ask Vercel for one); RelayDesk then stores new files there. See [Files](/docs/self-hosting#files).

## Example files

A local `.env.local`, as `npm run dev` creates it:

```bash title=".env.local"
DATABASE_URL=postgres://postgres:postgres@localhost:54329/relaydesk
APP_URL=http://localhost:3000
APP_SECRET=generated-for-you
CRON_SECRET=generated-for-you
```

A production deployment for a team that doesn't want the demo:

```bash title="Vercel"
DATABASE_URL=postgres://...            # set by the Postgres integration
DATABASE_URL_UNPOOLED=postgres://...   # set by the Postgres integration
APP_SECRET=...                         # openssl rand -base64 32
CRON_SECRET=...                        # openssl rand -base64 24
APP_URL=https://help.mlimacoffee.example
SMTP_URL=smtps://USER:PASSWORD@smtp.example.com:465
MAIL_FROM="Mlima Coffee <no-reply@mlimacoffee.example>"
DEMO_ACCOUNTS=off
```

## Related

:::cards
- icon:cloud-upload [Self-hosting](/docs/self-hosting): Deploy to Vercel, and how background work runs.
- icon:app-window [Demo workspace](/docs/self-hosting/demo): What `DEMO_ACCOUNTS` turns on and off.
- icon:shield-lock [Security](/docs/workspace/security): What `APP_SECRET` protects.
:::
