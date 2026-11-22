---
title: Demo workspace
sidebarTitle: Demo
description: The shared Mlima Coffee sample workspace on the sign-in page, what's in it, how it's built and rebuilt every day, what's fenced off, and how to turn it off.
keywords: sample data, demo accounts, try it, sandbox, mlima coffee, DEMO_ACCOUNTS, reset
---

The demo is a ready-made workspace for **Mlima Coffee**, a fictional coffee roaster in Nairobi that sells beans online, by subscription and to cafés and offices. It's full of realistic conversations, customers, reports and settings, so you can try RelayDesk without connecting anything. It's the same company these docs use in their examples.

Everyone who opens it shares it, and it starts fresh every day.

## Sign in to the demo

The sign-in page lists two accounts under **Demo accounts**. **Sign in** next to one opens the demo straight away, or type the details into the form:

| Account | Email | Password |
| --- | --- | --- |
| Wanjiru Kamau, admin, *Customer experience lead* | `wanjiru@mlimacoffee.example` | `relaydesk-demo` |
| Baraka Otieno, agent, *Support specialist* | `baraka@mlimacoffee.example` | `relaydesk-demo` |

Sign in as Wanjiru to see everything, including every setting; as Baraka to see what an agent sees. A strip across the top of the dashboard says you're in the demo, with **View as an agent** (or **View as the admin**) to switch accounts, and **Create your own workspace**, which signs you out and opens sign-up.

> [!WARNING]
> Other visitors can see whatever you type in the demo until it's rebuilt. Don't enter anything private.

## What's in it

| | |
| --- | --- |
| **Team** | Wanjiru and Baraka, plus Achieng Odhiambo (wholesale accounts), Faith Njeri (billing and subscriptions) and Kevin Mwangi (weekend support). Only Wanjiru and Baraka can sign in. |
| **Teams** | Orders & delivery, Billing, and Wholesale. |
| **Inboxes** | Website chat, Support email, WhatsApp, Instagram and Facebook Messenger. |
| **Conversations** | About 20 current ones, with notes, @mentions, SLA countdowns and snoozes, and two months of resolved history with ratings, so [Analytics](/docs/insights/analytics) and [Reports](/docs/insights/reports) have something to show. |
| **Customers** | Retail buyers, subscribers and wholesale cafés and offices, with notes and custom fields. |
| **Settings** | Business hours (Monday to Friday 08:00 to 18:00 and Saturday 09:00 to 14:00, Nairobi time) with an away message, satisfaction surveys, and auto-assignment with at most 15 open conversations each. |
| **Automation** | Eight labels, ten saved replies, five macros (three shared and two personal), two SLA policies (**Standard**, the default, and **Wholesale accounts**), and six [rules](/docs/automation/rules#examples), one of them switched off. |
| **Help center** | At `/help/demo`, with five categories and nine published articles (plus one draft), and the website chat built in. |

## How it's built and rebuilt

The demo is created the first time someone signs in to it. From then on, the first demo sign-in after it turns 24 hours old deletes it, with everything visitors added, and builds a new one. So it's at most a day old whenever someone signs in, but a demo nobody signs in to stays as it is.

- **The same every time.** The content is fixed and the random parts use a fixed seed, so each rebuild looks the same. Dates are worked out from the moment it's built: "two months of history" always ends yesterday.
- **Everyone is signed out at a rebuild.** Sessions in the old demo end with it, and the next sign-in lands in the new one.
- **Built once.** When several people sign in at the same moment, the first sign-in builds the demo and the others wait for it.
- **Files go too.** Files uploaded to the old demo are deleted with it, including from Vercel Blob.
- **API keys go too.** Keys created in the demo stop working when it's rebuilt.

The content lives in `lib/server/demo/content.ts` and the builder in `lib/server/demo/seed.ts`, if you want to change what's in it.

## What's fenced off {#limits}

The demo works like any other workspace, except for anything that could reach real people or lock other visitors out.

**Nothing leaves RelayDesk.**

- Replies on email, WhatsApp, Instagram and Messenger are marked as sent but never leave the server.
- No emails go out: no invitations, password resets, notification emails or website chat follow-ups. The team's addresses end in `.example`, which can never receive mail anyway.
- Webhooks are turned off: *Webhooks are turned off in the demo because they send data to other servers. Create your own workspace to try them.*

**Nothing comes in from outside, except the website chat.** The demo's email and Meta webhook addresses don't accept deliveries, and its channel credentials are random values, made fresh at every rebuild. The website chat works, on the demo's help center and anywhere you paste its snippet.

**People and accounts are fixed.** Visitors can't:

- change the demo people's names, job titles, photos or passwords (availability and notification settings still work);
- invite or remove teammates, change roles, or make password reset links;
- rename the workspace;
- connect real email, WhatsApp, Messenger or Instagram accounts, or change the demo inboxes' connections (adding a website chat inbox works);
- delete inboxes.

Wrong passwords never lock the demo accounts, so nobody can lock everyone else out, and nobody can sign up or be invited with an `@mlimacoffee.example` address.

**Search engines are asked not to index** the demo's help center, since anyone can publish articles in it.

Each blocked action explains itself, for example *Invites are turned off in the demo because they send email. Create your own workspace to invite your team.*

## Turn it off {#turn-it-off}

The demo is on unless you turn it off. On a deployment that's only for your own team, set this environment variable and redeploy:

```bash
DEMO_ACCOUNTS=off
```

`false`, `0` and `no` work too. Then:

- The demo accounts disappear from the sign-in page, and typing their details no longer works.
- Anyone signed in to the demo is signed out.
- The demo's help center, website chat and API keys stop working.
- The next run of the [scheduled job](/docs/self-hosting#background-work) deletes the demo workspace and its files.

Remove the variable, or set it to anything else, to bring the demo back: the next demo sign-in builds a fresh one.

If a regular workspace already uses the short name `demo`, the demo's help center gets a different address. New workspaces can't take `demo`.

## Related

:::cards
- icon:cloud-upload [Self-hosting](/docs/self-hosting): Deploy RelayDesk and run its background work.
- icon:variable [Environment variables](/docs/self-hosting/environment): `DEMO_ACCOUNTS` and everything else.
- icon:route [Automation rules](/docs/automation/rules#examples): The demo's rules, explained.
:::
