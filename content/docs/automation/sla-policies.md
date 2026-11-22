---
title: SLA policies
description: Set targets for how quickly your team replies and resolves, see a countdown on every conversation, and get told when a target is missed.
keywords: service level agreement, response time targets, first response, next response, resolution, breach, overdue, at risk
---

An SLA policy is a promise about speed: answer within an hour, reply to follow-ups within four, resolve within a day. Conversations with a policy show a countdown to their next deadline, and when one is missed, the assignee and every admin get a notification.

Mlima Coffee has two: **Standard** for everyone, and **Wholesale accounts**, with tighter targets for the cafés and offices it supplies every week.

## Create a policy

:::steps
### Open SLA policies

Admins go to **Settings → SLA policies** and choose **New policy**.

### Name it

Give it a **Name** (up to 60 characters) and, if you like, a **Description** your team will see in the list.

### Set the targets

Each target takes a number and **minutes**, **hours** or **days**, from 1 minute up to 90 days. A new policy starts with 1 hour, 4 hours and 1 day filled in. Clear a target to not track it, but keep at least one.

| Target | The clock starts | It stops |
| --- | --- | --- |
| **First response within** | When the conversation starts. | At your team's first reply. |
| **Next response within** | Each time the customer writes again after your team has replied. | At your team's next reply. |
| **Resolve within** | When the conversation starts. | When the conversation is resolved. |

### Choose the clock

**Only count business hours** is on by default: nights, weekends and other closed hours don't use up the time. Turn it off to count around the clock. See [Business hours and SLAs](#business-hours).

### Save

Choose **Save policy**. The list shows each policy's targets and its clock: **Business hours** or **24/7**.
:::

A new policy applies to nothing until you use it.

## Apply a policy

| How | When it applies |
| --- | --- |
| **Default SLA policy** in **Settings → General** | Every new conversation, from the moment it starts. The policy is marked **Default** in the list. |
| An [automation rule](/docs/automation/rules) with **Apply SLA policy** | When the rule runs, for example *when a conversation is created and the message mentions wholesale*. A rule overrides the default. |
| A [macro](/docs/inbox/macros) with **Apply SLA policy** | When a teammate runs the macro on a conversation. |

A conversation has one policy at a time; applying another replaces it. Conversations your team starts, like an outgoing email, don't get a first-response deadline, since nobody is waiting for you. Their resolution clock still runs, and next response applies once the customer writes back.

## How deadlines are worked out

When a policy is applied, RelayDesk stores the deadlines on the conversation:

- **First response** and **resolution** deadlines count from when the conversation **started**, even if the policy is applied later. A rule or macro that applies a one-hour policy to a conversation that's three hours old makes it overdue straight away.
- A **next response** deadline is set when the customer writes again after your team's last reply, counting from that message. More messages before you answer don't move it. It's cleared when your team replies or the conversation is resolved.

What counts as your team replying: a reply from a teammate, or one sent through the [API](/docs/api/messages/create). Private notes don't count, and neither do automatic messages: greetings, away messages, survey requests and messages sent by [rules](/docs/automation/rules).

Deadlines are fixed once they're set. Changing a policy's targets, or your business hours, affects deadlines set after the change, not the ones conversations already have.

There's no pause. The clock keeps running while a conversation is pending or snoozed, so the resolution target covers the time you spend waiting on the customer too. Reopening a resolved conversation doesn't restart it either: if the resolution deadline has passed, the reopened conversation shows as overdue.

## Business hours and SLAs {#business-hours}

With **Only count business hours** on, deadlines count only the time inside the hours set in **Settings → Business hours**, in your workspace's time zone. Mlima Coffee is open Monday to Friday 8:00 to 18:00 and Saturday 9:00 to 14:00, Nairobi time, so with a one-hour first response target:

| Customer writes | First response due |
| --- | --- |
| Friday 17:30 | Saturday 09:30 (30 minutes on Friday, 30 on Saturday) |
| Saturday 13:45 | Monday 08:45 |
| Sunday 20:00 | Monday 09:00 |

A **day** in a target is 24 hours of open time, not one working day. With Mlima Coffee's hours, a conversation that starts at 10:00 on a Friday with **Resolve within 1 day** is due at 09:00 the next Tuesday. If you mean “by the end of the next working day”, set the target in hours.

If business hours are turned off in **Settings → Business hours**, every policy counts around the clock, whatever its own setting.

## Countdowns and “at risk” {#countdowns}

Every conversation with a deadline still ahead shows a small countdown in the conversation list, at the top of the conversation, and as **SLA** in the details panel. It shows the nearest deadline that's still open: first response until your first reply, then next response while the customer is waiting, and resolution throughout.

| Looks like | Means |
| --- | --- |
| Grey, **Due in 2h 5m** | More than 15 minutes left. |
| Amber, **Due in 12m** | At risk: less than 15 minutes left. |
| Red with a flame, **Overdue 40m** | The target was missed. |

Resolved conversations don't show a countdown.

## When a target is missed {#breaches}

RelayDesk checks for missed targets in the background, about once a minute while anyone has RelayDesk or a chat window open, and after API requests and incoming channel messages (on a self-hosted install, also when the [scheduled job](/docs/self-hosting#background-work) runs). When it finds one, it notifies the conversation's assignee and every admin: *#42 missed its first response target*, with **next response** or **resolution** in place of **first response** as the case may be.

- Each conversation is reported once. If it misses its first response target and later its resolution target, only the first is reported, unless a different policy is applied in between.
- Each person chooses whether they get these in **Settings → Notifications**, with **One of my conversations misses its SLA target**. If they've turned on **Email me too**, they get an email as well. See [Notifications](/docs/inbox/notifications).

Missed targets aren't counted in [Analytics](/docs/insights/analytics) or [Reports](/docs/insights/reports). To track them over time, read the deadlines from the API: every [conversation](/docs/api/conversations) has `slaPolicyId`, `firstResponseDueAt`, `nextResponseDueAt` and `resolutionDueAt`.

## Edit or delete a policy

Edit a policy with the pencil next to it. New targets apply to deadlines set from then on.

Deleting a policy stops it from being applied, and conversations that had it no longer show a policy. The deadlines they already have stay, though: their countdowns keep running and a missed one is still reported, but no new next-response deadlines are set. If the deleted policy was the default, new conversations start without one.

## Troubleshooting

:::accordion A conversation shows overdue as soon as a rule applied the policy
First response and resolution deadlines count from when the conversation started. Apply the policy on *A conversation is created*, so the clock starts with the conversation.
:::

:::accordion The countdown didn't stop when we replied
Notes and automatic messages don't count as a reply. Once the first response is in, the countdown switches to the resolution deadline, or to next response when the customer writes again, so it keeps showing until the conversation is resolved.
:::

:::accordion Deadlines fall at night or on Sunday
The policy counts around the clock. Turn on **Only count business hours** for the policy, and check that **We keep set hours** is on in **Settings → Business hours**.
:::

:::accordion Nobody was told about a missed target
Notifications go to the assignee and admins who have **One of my conversations misses its SLA target** on. Unassigned conversations only notify admins. Each conversation is reported once.
:::

## Related

:::cards
- icon:calendar-time [Business hours](/docs/automation/business-hours): The hours that business-hours policies count.
- icon:route [Automation rules](/docs/automation/rules): Apply a policy to the conversations that need it.
- icon:bell [Notifications](/docs/inbox/notifications): Who hears about a missed target, and how.
- icon:math-function [Metrics](/docs/insights/metrics): How first response and resolution times are measured in reports.
:::
