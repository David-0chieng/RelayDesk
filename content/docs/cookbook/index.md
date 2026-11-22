---
title: Cookbook
description: Complete integrations you can copy and run, each built on the REST API, webhooks or the website chat, and tested against a real RelayDesk.
keywords: recipes, examples, integrations, tutorials, sample code, how to
---

Each recipe solves one job end to end for Mlima Coffee, a coffee roaster in Nairobi, and you can adapt it to your own business. It starts with what you'll have at the end and what you need, then builds a small program step by step in JavaScript and Python, explains how to test it, and finishes with what to change before it runs in production.

The programs use plain HTTP, with no SDK, so they're short and easy to follow into other languages. Every one of them has been run as printed against a RelayDesk server.

## Send things into RelayDesk

:::cards
- icon:forms [Turn a contact form into conversations](/docs/cookbook/contact-form): Messages from your website's form arrive as email conversations your team answers like any other.
- icon:truck-delivery [Send order updates by email or WhatsApp](/docs/cookbook/order-updates): Tell customers their order is on its way, and get their replies in the inbox.
- icon:refresh [Keep customers in sync with your database](/docs/cookbook/sync-customers): Your accounts and their custom fields in RelayDesk, and your team's changes back again.
:::

## React to what happens

:::cards
- icon:brand-slack [Post urgent and VIP conversations to Slack](/docs/cookbook/slack-alerts): A Slack message with who wrote, what they said and a link that opens the conversation.
- icon:mood-sad [Follow up on low satisfaction ratings](/docs/cookbook/low-ratings): Reopen the conversation and hand it to a team lead, with a note about what went wrong.
- icon:crown [Route VIP customers by their custom fields](/docs/cookbook/vip-routing): Priority, team and labels from your own data, before your rules run.
:::

## Get data out, and let customers in

:::cards
- icon:database-export [Export yesterday's conversations every night](/docs/cookbook/nightly-export): CSV files for your data warehouse, paged and rate limited properly.
- icon:login [Chat with signed-in customers](/docs/cookbook/signed-in-chat): Customers chat as themselves, on every device, and nobody can pretend to be them.
:::

## Before you start

- Most recipes need an [API key](/docs/api/authentication) with only the access they use. Each one says which.
- The ones that listen for [webhooks](/docs/webhooks) need an address RelayDesk can reach. While you build, a tunnel such as ngrok or Cloudflare Tunnel gives your computer one.
- The API recipes share one small helper, `relaydesk.mjs` or `relaydesk.py`, which waits out [rate limits](/docs/api/rate-limits) and retries temporary failures without doing anything twice. It's printed in full in each recipe that uses it. The nightly export makes hundreds of requests in a row, so it paces itself with its own instead.
