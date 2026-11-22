---
title: Metrics
description: Exactly how every number in Analytics, Reports and the satisfaction report is measured, what counts as a reply, and what's left out.
keywords: definitions, first response time, resolution time, median, average, business hours, csat, response rate, handled, resolution rate
---

Every figure in [Analytics](/docs/insights/analytics), [Reports](/docs/insights/reports) and the [satisfaction report](/docs/insights/satisfaction#report) comes from a few records RelayDesk keeps as things happen: when a conversation starts, when your team replies to a waiting customer, when a conversation is resolved, and when a customer rates you. This page defines each one.

## What counts as a reply {#replies}

Response times stop at your team's reply. These count:

- A reply written by a teammate, including one sent by running a [macro](/docs/inbox/macros).
- A reply sent through the [API](/docs/api/messages/create). It's credited to the teammate in `authorId` when there is one; otherwise it counts for the team but for no one person.

These don't:

- Private notes.
- Automatic messages: greetings, away messages, messages sent by [rules](/docs/automation/rules), auto-resolve's closing message and survey requests.
- Replies sent from outside RelayDesk, such as from Meta Business Suite. They show in the conversation but aren't counted.

After an automatic message, the customer is still waiting, as far as the numbers are concerned.

## Response and resolution times

| Metric | Starts | Ends | Credited to | Counted in the period when |
| --- | --- | --- | --- | --- |
| **First response** | When the conversation started: the customer's first message, at the time the channel says it was sent. | Your team's first reply. | Whoever sent the reply. | The reply was sent. |
| **Reply** (each later response) | When the customer started waiting: their first message after your team's last reply. | Your team's next reply. | Whoever sent the reply. | The reply was sent. |
| **Time to resolve** | When the conversation started. | The moment it's resolved. | Whoever it was assigned to at that moment. | It was resolved. |

- A conversation has at most one first response. Conversations your team started, like an outgoing email, have none: nobody was waiting.
- Later replies aren't shown as a time of their own anywhere. They're what makes a conversation count as **Handled**.
- Time to resolve is recorded every time a conversation is resolved, whoever or whatever resolves it, including [auto-resolve](/docs/automation/auto-resolve). A conversation that's reopened and resolved again is counted again, and both times are measured from when it started.
- Times count every minute, nights and weekends included, unless you choose [Business hours only](#business-hours).

## Medians and averages

**First response** and **Time to resolve** on Analytics, and **First reply** and **Time to resolve** on Reports, are **medians**: line the times up from fastest to slowest and take the middle one (with an even number, halfway between the middle two). A median shows the typical experience, and one conversation left over a long weekend can't drag it up the way it would an average.

Two figures are averages (means): **Average rating** in the satisfaction report, and **Avg response** on a [customer's profile](/docs/customers), which is the mean first response over all of that customer's conversations, ever.

## Every metric

| Metric | Where | Definition |
| --- | --- | --- |
| **New conversations** | Analytics, Reports | Conversations that started in the period, on any channel, including ones your team started. |
| **First response (median)**, **First reply** | Analytics, Reports | The median of the first responses sent in the period. |
| **Time to resolve (median)**, **Time to resolve** | Analytics, Reports | The median time to resolve of the resolutions in the period. |
| **Resolved** | Reports, Analytics chart | How many times conversations were resolved in the period. Per person, the resolutions while the conversation was assigned to them. |
| **Handled** | Reports | Conversations where the person sent the first response or a reply in the period, each counted once. For **Whole team**, each conversation counted once, whoever replied. |
| **Resolution rate** | Reports | Resolved divided by Handled, as a whole percentage. Can be more than 100%. |
| **Open right now**, **Open now** | Analytics, Reports | Conversations with the status **Open** at this moment, whatever the period. Pending and snoozed ones aren't included. |
| **Waiting on a reply** | Analytics | Of those, the ones where the customer wrote last. |
| **Unassigned** | Analytics | Open conversations with nobody assigned. |
| **Satisfaction**, **Satisfaction score** | Analytics, Reports, satisfaction report | Ratings of 4 or 5 divided by all ratings received in the period, to one decimal place. |
| **Responses** | Satisfaction report | Ratings received in the period. |
| **Average rating** | Satisfaction report | The mean of the ratings received in the period, from 1 to 5, to one decimal place. |
| **Response rate** | Satisfaction report | Of the surveys sent in the period, the share that have been answered, whenever the answer came. It can't go over 100%. |
| **By topic** | Reports | For each label, the conversations that started in the period and have that label now. |
| **Busiest hours** | Analytics | Conversations that started in each hour of each weekday, in your workspace's time zone. |

A rating belongs to the moment the customer first answered, and to whoever was assigned then. If they change their answer later, the new rating replaces the old one but keeps its original date and assignee.

## Periods and time zones {#periods}

- **Last 7 days** means today so far plus the six days before it, starting at midnight in your workspace's time zone (**Settings → General**). The same goes for 14, 28 and 90 days.
- Each day in a chart is a calendar day in that time zone.
- The comparison (*vs previous 7 days*) uses the same length of time immediately before the period. It's the relative change, `(this period − previous period) ÷ previous period`. On Analytics that applies to satisfaction too, so going from 80% to 88% shows as 10%. The satisfaction report shows the satisfaction score's change in points instead: *8 pts*.

## Business hours only {#business-hours}

Every first response, reply and resolution is recorded twice: the elapsed time, and the time that fell inside your [business hours](/docs/automation/business-hours). **Business hours only** on Analytics and Reports switches the times to the second.

- A customer who writes at 17:30 on Friday and gets an answer at 12:30 on Saturday waited 19 hours, but only 4 business hours at Mlima Coffee: 30 minutes on Friday and three and a half hours on Saturday morning.
- The business-hours time uses the hours you had **when it was recorded**. Changing your hours later doesn't change past numbers.
- If business hours were off when a time was recorded, both figures are the same.
- Counts and ratings aren't affected, and the satisfaction report has no switch.

## Who and what is counted

- **Agents** see figures for the inboxes they're a member of. Admins see every inbox.
- **Filters** on the satisfaction report use the conversation's current inbox and team, and, for **Agent**, whoever was assigned when the customer answered.
- **Deleted customers** take their conversations with them, so their conversations, response times and ratings disappear from every report, including past periods.
- **People who leave** the workspace lose their row in Reports, but what they did stays in the **Whole team** totals.
- **Blocked customers'** conversations start resolved: they count as new conversations, but not as resolved.

## Related

:::cards
- icon:chart-bar [Analytics](/docs/insights/analytics): The overview of these numbers.
- icon:report-analytics [Reports](/docs/insights/reports): Per person, per channel and per topic.
- icon:mood-smile [Satisfaction](/docs/insights/satisfaction): How ratings are collected.
- icon:hourglass [SLA policies](/docs/automation/sla-policies): Targets for the same response and resolution times.
:::
