# RelayDesk

A shared inbox for customer support. Messages from your website chat, email, WhatsApp, Facebook Messenger and Instagram arrive in one list, and your team answers them together: assigning conversations, leaving private notes, using saved replies and keeping an eye on response times.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Postgres (Drizzle ORM) and TanStack Query.

## What's in it

- **Inbox**: Mine, Unassigned, All and Mentions views; per-inbox, team and label filters; open / pending / snoozed / resolved; bulk actions; unread markers; keyboard shortcuts (Alt+J/K to move, Alt+E to resolve; press `?` for the full list).
- **Folders**: filter the list (who it's assigned to, inbox, team, label, priority, unread) and save it as a personal folder in the sidebar.
- **Replies**: reply or private note with @mentions, saved replies with `{{contact.first_name | there}}` variables (type `/`), attachments, emoji, help center article links, "send and resolve", WhatsApp templates outside the 24-hour window.
- **Macros**: several actions in one click (reply, note, labels, assign, team, priority, status, snooze), run from a conversation's ⚡ button or on up to 25 conversations from the list. Agents keep personal macros; admins share them with the team. A step that can't be done is reported and the rest still run.
- **Live updates**: new messages, typing and "someone else is viewing" appear without refreshing; desktop notifications and a sound for new messages.
- **Customers**: profiles with every conversation across channels, notes, custom fields and your own customer ID, merge duplicates, block, CSV export and import.
- **Routing**: round-robin auto-assignment among online agents (with a per-agent cap), teams, automation rules (when X happens and conditions match, assign, label, set priority, reply, snooze …), SLA policies with breach alerts, business hours with an away message, auto-resolve.
- **Satisfaction**: a 1–5 rating after a conversation is resolved, in the chat or by link on other channels.
- **Analytics and reports**: volume, first response and resolution times (optionally in business hours only), busiest hours, per-agent and per-channel tables, and a customer satisfaction report (score, response rate, rating spread, every comment, filter by inbox, team, agent or rating), all exportable as CSV.
- **Help center**: categories and Markdown articles with search, feedback and view counts, published at `/help/<your-workspace>`, with your website chat built in.
- **API and webhooks**: a REST API with API keys, and signed webhooks for conversations, messages, customers and ratings.
- **Website chat**: a small script for your site, with a pre-chat form, file sharing, typing indicators, offline email capture, email follow-up when a visitor leaves before you reply, and identity verification for signed-in customers.

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

The first run creates `.env.local` with fresh secrets, starts a local Postgres on port 54329 (no Docker needed; data lives in `.data/postgres`), applies the migrations and starts Next.js. Ctrl+C stops both.

Open http://localhost:3000, click **Get Started** and create your workspace. It comes with a website chat inbox: open **Settings → Inboxes → Website chat** to copy the snippet, or use "Open the chat as a customer would" to try it straight away. To look around first, pick one of the [demo accounts](#demo-accounts) on the sign-in page instead.

To use another Postgres, set `DATABASE_URL` in `.env.local`; `npm run dev` then only migrates it and starts Next.js. `npm run db:local` and `npm run db:migrate` still work on their own, and `npm run dev:next` runs plain `next dev`.

## Demo accounts

The sign-in page lists two accounts in **Mlima Coffee**, a sample coffee roaster in Nairobi. One click signs you in, or type the details:

| Account | Email | Password |
| --- | --- | --- |
| Wanjiru Kamau, admin | `wanjiru@mlimacoffee.example` | `relaydesk-demo` |
| Baraka Otieno, agent | `baraka@mlimacoffee.example` | `relaydesk-demo` |

The demo workspace is built the first time someone signs in to it, and rebuilt from scratch at the first demo sign-in after it turns 24 hours old. It has five inboxes (website chat, email, WhatsApp, Instagram and Messenger), about 20 current conversations with notes, mentions, SLAs and snoozes, two months of resolved history with ratings so the reports and analytics have something to show, plus customers, saved replies, macros, automation rules, folders, and a help center at `/help/demo` with a working chat.

Everyone shares it, so it's fenced in:

- It never sends anything. Replies on email, WhatsApp, Instagram and Messenger are marked sent without leaving the server, no system email goes to demo addresses or the demo's chat visitors, and webhooks are turned off.
- Nothing comes in from outside except the website chat: the demo's email and Meta webhook URLs don't accept deliveries, and its channel credentials are random values made fresh with each rebuild.
- Visitors can't change the demo people's names, photos or passwords, invite or remove teammates, change roles, rename the workspace, connect real channel accounts, delete inboxes, or lock the accounts with wrong passwords. Adding a website chat inbox still works. Nobody can sign up or be invited with a `@mlimacoffee.example` address.
- Its help center asks search engines not to index it, since anyone in the demo can publish articles.

The content and the builder live in [`lib/server/demo`](lib/server/demo). Set `DEMO_ACCOUNTS=off` to turn the demo off: the accounts disappear from the sign-in page, open demo sessions end, its help center, chat and API keys stop working, and the next run of the cron job deletes it.

## Environment variables

| Variable | Needed | What it's for |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection. `POSTGRES_URL` also works; migrations prefer `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING` when present. |
| `APP_SECRET` | yes | At least 32 random characters. Signs sessions and links, and encrypts channel credentials. Don't change it once set. |
| `CRON_SECRET` | yes | Protects `/api/cron/tick`. |
| `APP_URL` | no | Public URL used in emails, webhook URLs and the widget snippet. Defaults to the Vercel production domain. |
| `SMTP_URL`, `MAIL_FROM` | no | System email: invites, password resets, survey links, website chat follow-ups. Without it, invite and reset links are shown to the admin to share instead. |
| `BLOB_READ_WRITE_TOKEN` | no | Store uploads in Vercel Blob. Without it, files are kept in Postgres. |
| `CONTACT_WEBHOOK_URL` | no | Forwards the marketing site's contact form as a JSON POST (Slack workflow, Zapier, your CRM …). |
| `META_GRAPH_VERSION` | no | Graph API version for Meta channels (default `v27.0`). |
| `DATABASE_POOL_SIZE` | no | Connections per server instance (default 5 on Vercel). |
| `DEMO_ACCOUNTS` | no | Set to `off` to remove the [demo accounts](#demo-accounts) from the sign-in page and turn the demo workspace off. On by default. |

## Deploy to Vercel

1. Import the repository in Vercel.
2. Add a Postgres database from the Vercel Marketplace (Neon works well). It sets `DATABASE_URL` and friends.
3. Add `APP_SECRET` and `CRON_SECRET`. Add `SMTP_URL`/`MAIL_FROM` and a Blob store if you want them.
4. Deploy. The `vercel-build` script applies database migrations before building.

**Background work** (waking snoozed conversations, SLA alerts, auto-resolve, fetching IMAP mail, retrying webhooks, chat follow-up emails) runs in a short "tick" about once a minute while anyone has the dashboard or a chat window open, and from the cron job in [`vercel.json`](vercel.json). The cron is set to once a day so it deploys on the Hobby plan. On Pro, change the schedule to `* * * * *` so the work also happens when nobody is online, or call `GET /api/cron/tick` with `Authorization: Bearer $CRON_SECRET` from any scheduler.

## Connecting channels

Add inboxes in **Settings → Inboxes → Add an inbox**. Credentials are checked with the provider before anything is saved, and secrets are stored encrypted. After saving, each inbox shows the webhook URL (and for Meta, the verify token) to paste into the provider.

### Website chat

Paste the snippet before `</body>` on every page:

```html
<script src="https://YOUR-RELAYDESK-DOMAIN/widget.js" data-relaydesk="WIDGET_KEY" defer></script>
```

Optional: set `window.RelayDeskSettings = { user: { name, email } }` before the tag to fill in the pre-chat form, and call `window.RelayDesk.open()` from your own buttons (calls made before the chat has loaded open it once it's ready). Restrict which sites may load the chat with the inbox's "Allowed websites" setting. The loader works under a strict Content Security Policy: it styles itself with a constructed stylesheet, so `'unsafe-inline'` isn't needed. Step-by-step guides for WordPress, Shopify, Webflow, Wix, Squarespace, Google Tag Manager, Next.js, React, Vue and single-page apps are in the docs under `/docs/chat`.

**Signed-in customers (identity verification).** Turn on **Verify signed-in visitors** in the inbox's settings and copy its identity key to your server. For each signed-in user, your server computes `HMAC-SHA256(user id)` with that key (hex), and the page passes it along:

```html
<script>
  window.RelayDeskSettings = { user: { id: "123", name: "Amina Hassan", email: "amina@example.com", hash: "…from your server…" } }
</script>
```

Verified visitors skip the pre-chat form, keep their chat history on every device, are matched to the customer with the same customer ID (from an import or the API), and show as verified to your team. A chat started before signing in carries on afterwards. A wrong hash is never trusted: the visitor chats as a guest (or is refused, if you turn on **Only signed-in visitors can chat**). In single-page apps call `RelayDesk.identify({ id, name, email, hash })` after sign-in and `RelayDesk.shutdown()` on sign-out (then `RelayDesk.boot()` to show the chat again). Making a new key ends every verified session.

### Email

Replies go out through your SMTP server (your provider's SMTP settings, or an app password for Gmail / Google Workspace / Microsoft 365). For incoming mail, pick one:

- **IMAP**: turn on "Fetch new mail over IMAP" and RelayDesk checks the mailbox on every background tick (about once a minute; see Deploy).
- **Forwarding service**: point an inbound-mail webhook at the inbox's URL. It accepts the raw message as the request body (for example from a Cloudflare Email Worker), Postmark's JSON with "Include raw email content" on, SendGrid Inbound Parse with "POST the raw, full MIME message", and Mailgun routes forwarding to a URL ending in `mime`.

Replies thread properly in your customers' mail apps (Message-ID, In-Reply-To and References), quoted text is trimmed, and automatic replies and bounces are ignored.

### WhatsApp (Cloud API)

1. In [Meta for Developers](https://developers.facebook.com/), create an app (type Business) and add WhatsApp.
2. Note the **phone number ID** and **WhatsApp Business Account ID** from WhatsApp → API Setup, and the **app secret** from App settings → Basic.
3. In Business Settings, create a system user with `whatsapp_business_messaging` and `whatsapp_business_management`, and generate a permanent token.
4. Add the inbox in RelayDesk, then in WhatsApp → Configuration set the callback URL and verify token it shows and subscribe to the `messages` field.

Customers can be answered freely for 24 hours after their last message; after that WhatsApp only accepts approved templates, which RelayDesk lists for you in the composer.

### Facebook Messenger

1. In your Meta app, add Messenger and connect your Facebook Page.
2. Generate a **Page access token** (the app needs `pages_messaging` and `pages_manage_metadata`) and copy the **app secret**.
3. Add the inbox in RelayDesk (it subscribes the page for you), then set the callback URL and verify token under Messenger → Webhooks with the fields `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`, `message_echoes` and `message_reactions`.

Turn on "Reply for up to 7 days (human agent tag)" if your app has Meta's Human Agent permission; otherwise replies are allowed for 24 hours after the customer's last message.

### Instagram

Uses the Instagram API with Instagram Login, so the account must be a professional (business or creator) account.

1. In your Meta app, add Instagram → API setup with Instagram login, and copy the **Instagram app secret**.
2. Generate an access token for the account (`instagram_business_basic`, `instagram_business_manage_messages`).
3. Add the inbox in RelayDesk, then set the webhook callback URL and verify token, subscribing to `messages`, `messaging_seen` and `message_reactions`.

Meta requires App Review before these permissions work for people outside your app's roles.

## Importing customers

Admins can import a CSV file from **Customers → Import** (up to 10,000 rows or 4 MB). Columns are recognised by name: name (or first and last name), email, phone, company, location (or city and country) and identifier (your own customer ID); any other column becomes a custom field. Rows match existing customers by RelayDesk ID (from an export), then customer ID, then email, then phone, and update them; empty cells don't erase anything. The preview shows how each column will be used, and rows that can't be imported are listed with the reason. Excel files saved as plain "CSV" (Windows-1252) and semicolon-separated files work too, and an export can be edited and imported back. Imports don't send contact webhooks.

## API and webhooks

The docs are built in at **`/docs`**: guides for your team, install guides and the JavaScript API for the website chat, the REST API reference, webhooks and a cookbook. The pages are Markdown files in [`content/docs`](content/docs) ([`content/README.md`](content/README.md) explains the format). The endpoint and webhook event pages, `/openapi.json` (OpenAPI 3.1) and every API example are generated from one description of the API in [`lib/docs/api/spec.ts`](lib/docs/api/spec.ts), so they can't disagree. Each endpoint page has a **Try it** console that sends real requests with a key pasted into the browser tab, and examples in cURL, Python, JavaScript, PHP, Go, Java and Ruby. Every example uses this deployment's `APP_URL`.

For AI tools, every page has a **Copy page** menu and a Markdown copy at its address plus `.md` (e.g. `/docs/quickstart.md`, also served for `Accept: text/markdown`), with an index at `/llms.txt` and every page in one file at `/llms-full.txt`. Answers to "Was this page helpful?" are stored in the `docs_feedback` table.

Create an API key in **Settings → API & webhooks** and send it as `Authorization: Bearer rdk_…` to `https://YOUR-DOMAIN/api/v1`. In short: read the workspace, list, read, start and update conversations (status, assignee, team, priority, labels), read and post messages or private notes, and list, find, create, update and delete customers (including their `identifier`, your own ID for them, which must be unique).

- **Keys** have per-resource permissions (conversations and customers: none, read or write), an optional expiry, and can be rolled with a grace period or revoked. Only a SHA-256 hash is stored. Keys are `rdk_` + 30 random characters + a CRC-32 checksum, so secret scanners can recognise them.
- **Every response** has a `Request-Id` header; requests made with your keys are listed in the dashboard's request log for 14 days. Errors are `{ "error", "code", "fields", "requestId" }`.
- **Rate limit**: 300 requests a minute per key, with `X-RateLimit-Limit`, `-Remaining` and `-Reset` headers, and `Retry-After` on a 429.
- **Idempotency**: POSTs accept an `Idempotency-Key` header; the first response is replayed for 24 hours.

Webhooks are POSTed as JSON with `X-RelayDesk-Event`, `X-RelayDesk-Delivery`, `X-RelayDesk-Timestamp` and `X-RelayDesk-Signature` (`sha256=` + HMAC-SHA256 of `timestamp.body` with the webhook's signing secret). Failed deliveries are retried 7 more times over about two days (after 1 minute, then 5 and 30 minutes, 2, 6, 12 and 24 hours). Each webhook's **Deliveries** list shows its 30 most recent deliveries (kept for 30 days) and can resend any of them. Signing secrets can be rolled with a 24-hour overlap: `X-RelayDesk-Signature` always carries exactly one signature made with the current secret, and during the overlap `X-RelayDesk-Signature-Previous` carries one made with the old secret.

## Help center

Write articles in **Help center** (admins only) and turn it on. It's published at `/help/<workspace-slug>`, with search, categories, "Was this helpful?" votes and your website chat for anyone still stuck. While it's off, only your team can preview it. Agents can drop article links into replies from the book icon in the composer.

## Contact form

"Contact Sales" on the pricing section, "Send us a message" under the FAQ and "Contact" in the footer open the same dialog. It submits to a Server Action in [`lib/contact-actions.ts`](lib/contact-actions.ts), which validates the fields on the server and ignores bots that fill in a hidden trap field. Set `CONTACT_WEBHOOK_URL` to forward requests; without it they're only written to the server log.

## Project layout

| Path | What's there |
| --- | --- |
| `app/(marketing)` | Landing page |
| `app/(auth)` | Sign up, sign in, invites, password reset |
| `app/(dashboard)` | Inbox, customers, analytics, reports, help center, settings |
| `app/help`, `app/survey`, `app/widget` | Public help center, satisfaction survey, website chat window |
| `app/api/app` | Dashboard API (session cookie) |
| `app/api/v1` | Public REST API (API keys) |
| `app/api/webhooks` | Incoming Meta and email webhooks |
| `content/docs` | The docs pages, in Markdown |
| `app/docs`, `components/docs`, `lib/docs` | The docs site at `/docs`: Markdown rendering, navigation, search, the API description and the generated reference |
| `lib/server` | Database schema, services, channel adapters, auth, realtime |
| `public/widget.js` | The website chat loader |

The hero images in [`public/screenshots/`](public/screenshots) are 2× captures of `/inbox` at 1600×900 (light and dark). Re-capture them if the inbox design changes.

## Before you launch

- Plan limits and prices in [`PricingSection.tsx`](components/Blocks/PricingSection.tsx) are placeholders, and nothing enforces them yet.
- The demo accounts are on by default. Set `DEMO_ACCOUNTS=off` if this deployment is only for your own team.
- There are no Privacy or Terms pages yet. Meta requires a privacy policy URL for app review; add the pages and link them from the footer.
- Send a test from every channel you connect, and from **Settings → API & webhooks → Send test** for each webhook.
- The docs' [versioning page](content/docs/api/versioning.md) doesn't say how long an old API version keeps working after a new one ships. Add your policy there before you publish a second version.

## Credits

Icons: [Lucide](https://lucide.dev) (ISC) and [Tabler Icons](https://tabler.io/icons) (MIT).
