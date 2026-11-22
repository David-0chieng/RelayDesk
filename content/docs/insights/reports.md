---
title: Reports
description: Each teammate's workload, response times, resolutions and ratings, the same by channel, the topics customers ask about, and a CSV export of it all.
keywords: team performance, agent performance, leaderboard, productivity, by channel, by label, topics, export csv
---

**Reports**, in the sidebar, has two tabs. **Team performance**, described here, shows how each person and each channel is doing. **Customer satisfaction** has every rating and comment; see [Satisfaction](/docs/insights/satisfaction#report).

![The Team performance report for Mlima Coffee](/docs/reports.webp)

The period, **Business hours only** and **Export CSV** work as on [Analytics](/docs/insights/analytics#choose-the-period): the last 7, 14, 28 or 90 days in your workspace's time zone, response and resolution times counted in business hours only if you like, and the choice kept in the page's address. The line under the title gives the period's total: *231 conversations started Oct 25 – Nov 21.*

## Agent performance

One row per person in your workspace, whether or not they did anything in the period, and a **Whole team** row at the bottom.

| Column | What it counts |
| --- | --- |
| **Handled** | Conversations the person answered in the period: sent the first reply, or replied while the customer was waiting. |
| **Resolved** | Conversations resolved in the period while assigned to them, by anyone, including auto-resolve. |
| **Resolution rate** | Resolved divided by Handled. It can go over 100%: resolving a conversation that someone else answered counts for you, but handling it doesn't. |
| **First reply** | The median time to the first reply, for first replies the person sent in the period. |
| **Time to resolve** | The median time from start to resolved, for the conversations counted under Resolved. |
| **Satisfaction** | The share of 4 and 5 ratings among ratings for conversations assigned to them when the customer answered. |
| **Open now** | Open conversations assigned to them right now, whatever the period. Pending and snoozed ones aren't counted. |

Click a column heading to sort by it, and again to reverse. The table starts with the most conversations handled first.

The **Whole team** row counts everyone's work, including replies sent through the API, conversations resolved while unassigned, and the work of people who have since left the workspace. That's why it can be more than the rows above it added up. Its **Handled** counts each conversation once, however many people replied.

Precise definitions, including what doesn't count as a reply, are on [Metrics](/docs/insights/metrics).

## By channel

| Column | What it counts |
| --- | --- |
| **Channel** | Website chat, Email, WhatsApp, Messenger or Instagram. |
| **Conversations** | Conversations that started in the period on that channel, and their share of all of them. |
| **Resolved** | Resolutions in the period. |
| **First reply** | The median time to the first reply. |
| **Satisfaction** | The share of 4 and 5 ratings. |

Channels with nothing in the period aren't listed.

## By topic

Your [labels](/docs/inbox/labels-and-folders), with how many of the period's new conversations have each one and what share of all the period's conversations that is. It counts the labels conversations have now, so labelling last week's conversations today changes last week's numbers. Labels on no conversation in the period are left out.

At Mlima Coffee, **delivery** and **subscription** usually top the list. If yours is empty, start labelling conversations by topic, by hand or with [rules](/docs/automation/rules#tag-refund-requests).

## Who sees what

Everyone can open Reports. Agents see every teammate's row, but counting only the conversations in the inboxes they're a member of, and the totals the same way.

## Export {#export}

**Export CSV** downloads the report as you see it, for the same period and with the same business-hours setting, as `relaydesk-report-2026-10-25.csv` (named after the period's first day). It opens in any spreadsheet and has:

1. A heading line with your workspace's name, then the period and time zone, with *business hours only* added when that's on.
2. The agent table: `Agent`, `Handled`, `Resolved`, `Resolution rate %`, `Median first reply (min)`, `Median time to resolve (min)`, `Satisfaction %` and `Open now`, followed by a `Whole team` row.
3. The channel table: `Channel`, `Conversations`, `Resolved`, `Median first reply (min)` and `Satisfaction %`. Channels are written as `widget`, `email`, `whatsapp`, `messenger` and `instagram`.
4. The topic table: `Label` and `Conversations`.

Times are in minutes with one decimal place; cells with nothing to show are empty. For ratings and comments, export from the [Customer satisfaction](/docs/insights/satisfaction#export) tab.

## Related

:::cards
- icon:chart-bar [Analytics](/docs/insights/analytics): Volume, trends and the busiest hours.
- icon:mood-smile [Satisfaction](/docs/insights/satisfaction): Every rating and comment, with filters and its own export.
- icon:math-function [Metrics](/docs/insights/metrics): How each number is worked out.
- icon:database-export [Nightly export](/docs/cookbook/nightly-export): Copy conversations to your own systems with the API.
:::
