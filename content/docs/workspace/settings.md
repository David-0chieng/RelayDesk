---
title: Workspace settings
sidebarTitle: Settings
description: Every setting in a RelayDesk workspace, where it lives, what it does and what it starts as.
keywords: configuration, preferences, general settings, time zone, workspace name, auto-assignment, defaults
---

Settings are in **Settings**, at the bottom of the sidebar. Everyone has **Profile**, **Notifications** and **Macros**; the rest is for admins. Changes take effect as soon as they're saved, and open dashboards pick them up without a reload.

| Page | What's there | More |
| --- | --- | --- |
| **Profile** | Your name, job title, phone and photo, and your password. Your sign-in email can't be changed. | [Security](/docs/workspace/security#passwords) |
| **Notifications** | What you're told about, and how: in RelayDesk, with a sound, as desktop alerts, by email. | [Notifications](/docs/inbox/notifications) |
| **General** | The workspace's name and time zone, auto-assignment, satisfaction surveys, auto-resolve and the default SLA policy. | [Below](#general) |
| **Business hours** | Opening hours, the away message and the greeting. | [Business hours](/docs/automation/business-hours) |
| **Inboxes** | Your channels: add, connect, turn off or delete inboxes, choose who works in each, and set up the website chat. | [Channels](/docs/channels) |
| **Team members** | Invite people, change roles, reset passwords, remove people. | [Team and roles](/docs/workspace/team) |
| **Teams** | Groups of people, and whether conversations routed to them are auto-assigned within the team. | [Teams](/docs/workspace/team#teams) |
| **Labels** | The labels your team can put on conversations: name, color and description. | [Labels and folders](/docs/inbox/labels-and-folders) |
| **Saved replies** | Answers your team inserts by typing `/`. | [Saved replies](/docs/inbox/saved-replies) |
| **Macros** | Your own macros, and for admins the shared ones. | [Macros](/docs/inbox/macros) |
| **Rules** | Automation rules. | [Automation rules](/docs/automation/rules) |
| **SLA policies** | Response and resolution targets. | [SLA policies](/docs/automation/sla-policies) |
| **API & webhooks** | API keys, the request log and webhooks. | [API](/docs/api), [Webhooks](/docs/webhooks) |

The help center has its own **Help center settings**, on the **Help center** page: whether it's on, its title, welcome line and accent color. See [Help center](/docs/help-center#branding).

## General {#general}

**Settings → General** holds the workspace-wide switches. **Save changes** at the bottom saves the whole page.

### Workspace

- **Workspace name**: 2 to 60 characters. Your team sees it, and so do customers: on your help center, on the satisfaction survey page, and in the follow-up emails website chat visitors get when they've missed a reply.
- **Time zone**: the zone your [business hours](/docs/automation/business-hours), [reports](/docs/insights/metrics#periods) and dates use. Pick it from the list of world time zones.

Your workspace also has a short name, made from its name when it was created, that appears in your [help center's address](/docs/help-center#address). It doesn't change when you rename the workspace, and can't be edited.

### Assignment

- **Assign new conversations automatically** gives each new conversation to the next teammate in turn, among the people in its inbox who are online. If nobody is, it waits in **Unassigned**. Each inbox can also turn this off for itself. See [Assignment](/docs/inbox/assignment).
- **Most open conversations per person**: 1 to 500, or empty for no limit. People who already have that many unresolved conversations are skipped.

### Satisfaction surveys

- **Send a survey when a conversation is resolved**: a 1 to 5 rating request, inline in the website chat and as a link on other channels.
- **Question**: up to 200 characters.

See [Customer satisfaction](/docs/insights/satisfaction).

### Auto-resolve

- **Resolve open conversations with no activity**: closes conversations where your team spoke last and nothing has happened since.
- **After (hours)**: 1 to 2,160 (90 days).
- **Closing message**: up to 1,000 characters, sent as the conversation closes. Leave it empty to close quietly.

See [Auto-resolve](/docs/automation/auto-resolve).

### Default SLA policy

The [SLA policy](/docs/automation/sla-policies) every new conversation starts with, or **None**. Rules and macros can apply a different one.

## What a new workspace starts with {#defaults}

| Setting | Starts as |
| --- | --- |
| Inboxes | One **Website chat** inbox, with the person who signed up in it. |
| Time zone | Africa/Nairobi |
| Business hours | Off. Monday to Friday, 08:00 to 17:00, is filled in, ready to turn on. |
| Away message | Off: *Thanks for getting in touch! We're away right now and will reply as soon as we're back.* |
| Greeting | Off: *Hi there! How can we help?* |
| Auto-assignment | On, with no limit per person. |
| Satisfaction surveys | On: *How would you rate the help you got today?* |
| Auto-resolve | Off, set to 72 hours, with a closing message ready. |
| Default SLA policy | None, and no policies. |
| Help center | Off, titled *Help center*, with the welcome line *Answers to common questions.* and an amber accent, `#f2a428`. |
| Labels, teams, saved replies, rules, macros | None. |

The person who signs up is the workspace's first admin.

## Your own settings

**Profile** and **Notifications** are per person, and belong to you in this workspace:

- **Profile**: **Full name**, **Job title**, **Phone**, a photo (PNG, JPG, GIF or WebP), and **Password**. **Email** is shown but can't be changed: you sign in with it.
- **Notifications**: which events reach you, and whether with a sound, a desktop alert or an email. See [Notifications](/docs/inbox/notifications).

Your availability, **Online**, **Busy** or **Offline**, is set from the menu at the top of the page. See [Availability](/docs/workspace/team#availability).

## Related

:::cards
- icon:users-group [Team and roles](/docs/workspace/team): Who can change which settings.
- icon:shield-lock [Security](/docs/workspace/security): Sign-in, sessions, API keys and webhook secrets.
- icon:variable [Environment variables](/docs/self-hosting/environment): Server-level settings, for self-hosted installs.
:::
