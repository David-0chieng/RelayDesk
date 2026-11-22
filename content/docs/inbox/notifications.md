---
title: Notifications
description: What RelayDesk tells you about and how, from the bell to sounds, desktop alerts and email. Everyone chooses their own in Settings → Notifications.
keywords: alerts, bell, sound, chime, desktop notifications, email notifications, mentions, assignments, sla breach, unread
---

RelayDesk tells you when something needs you: a conversation assigned to you, a customer writing back, a teammate mentioning you, or an SLA target slipping. Each notification goes in the bell at the top of the page, and can also play a sound, pop up on your desktop or arrive by email. Everyone sets their own in **Settings → Notifications**.

## What you're notified about

| Notification | When | Who gets it | Setting |
| --- | --- | --- | --- |
| "New conversation from Amina Hassan" | A new conversation arrives and nobody is assigned | Everyone who works in the inbox | **A customer replies in my conversations** |
| "New conversation from Amina Hassan assigned to you" | Auto-assignment gives you a new conversation | You | **A conversation is assigned to me** |
| "Wanjiru Kamau assigned #42 to you" | Someone assigns you a conversation. It says "RelayDesk" when auto-assignment or a rule did it | You | **A conversation is assigned to me** |
| "Amina Hassan replied" | The customer writes again in a conversation assigned to you | You | **A customer replies in my conversations** |
| "Wanjiru Kamau mentioned you in #42" | A teammate @mentions you in a private note | You | **Someone @mentions me in a private note** |
| "#42 missed its first response target" | A conversation misses an SLA target: first response, next response or resolution | The assignee and every admin | **One of my conversations misses its SLA target** |

Each notification shows the start of the latest message under its title. A customer without a name is shown by their email or phone number, or as "A visitor".

A few rules apply to all of them:

- You're never notified about something you did yourself.
- A [muted](/docs/inbox/conversations#mute) conversation, or one from a blocked customer, doesn't notify anyone when the customer writes. Assignments, mentions and SLA alerts still come through.
- An SLA alert is sent once per conversation, even if it misses more than one target.

## Where notifications show up

### The bell

![The notifications list open under the bell, with a missed SLA target, a reply, a new conversation and a mention](/docs/inbox-notifications.webp)

The bell at the top of every page shows a red count of unread notifications (up to "9+"), and your browser tab's title shows it too, like "(3) Inbox · RelayDesk". Open the bell to see your most recent notifications, newest first, with unread ones in bold. Choose one to open its conversation; it's marked as read. **Mark all as read** clears the count. Notifications are kept for 90 days.

### Sound

With **Play a sound** on, a soft chime plays for each new notification, unless you're already looking at that conversation. Browsers don't let a page play sound until you've clicked or typed in it, so the chime starts working after your first click in RelayDesk.

### Desktop alerts

With **Desktop alerts** on, a notification pops up on your computer when RelayDesk is open in a tab you're not looking at. Click it to go to the conversation. Turning the setting on asks your browser for permission; if you haven't answered yet, the bell shows **Turn on desktop alerts**.

### Email

With **Email me too** on, each notification is also emailed to the address you sign in with, with the subject "Wanjiru Kamau assigned #42 to you · #42" and an **Open conversation #42** button. Email reaches you even when RelayDesk is closed. It needs outgoing email set up on your RelayDesk server; without it, the switch is off and says "Email alerts need outgoing mail (SMTP_URL) set up on the server."

Sound and desktop alerts only work while RelayDesk is open in a browser tab.

## Choose your notifications

Go to **Settings → Notifications**. Your choices are yours alone, and apply straight away.

| Setting | Starts |
| --- | --- |
| **What to tell you about** | |
| A conversation is assigned to me | On |
| A customer replies in my conversations | On |
| Someone @mentions me in a private note | On |
| One of my conversations misses its SLA target | On |
| **How to tell you** | |
| Play a sound | On |
| Desktop alerts | Off |
| Email me too | Off |

Turning a type off stops it everywhere, the bell included. "New conversation" alerts follow **A customer replies in my conversations**.

## Other ways RelayDesk keeps you up to date

Not everything is a notification. The sidebar counts open conversations in each view, unread conversations are bold with a blue dot in the list, and the list, the conversation and the counts all update live as your team works. If the live connection drops for more than a few seconds, **Reconnecting…** appears at the top of the page until it's back.

## Troubleshooting

:::accordion I don't hear the chime
Check that **Play a sound** is on, then click anywhere in RelayDesk: browsers block sound until you interact with the page. There's no chime for the conversation you're looking at. Also check the browser tab isn't muted.
:::

:::accordion Desktop alerts don't appear
They only appear while RelayDesk is open in a tab you aren't looking at. If **Desktop alerts** is greyed out with "Your browser is blocking notifications for this site", allow notifications for RelayDesk in your browser's site settings, then come back. Your computer's do-not-disturb or focus mode can also hide them.
:::

:::accordion I wasn't told about a new conversation
New conversation alerts go to the people who work in the inbox, and only when nobody is assigned: if auto-assignment gave it to a teammate, only they hear about it. Check you're a member of the inbox, that **A customer replies in my conversations** is on, and that the customer isn't blocked.
:::

:::accordion Notification emails don't arrive
**Email me too** needs outgoing email on the server; if the switch is greyed out, ask whoever runs your RelayDesk to set it up. Emails go to the address you sign in with, shown under the switch. Check your spam folder.
:::
