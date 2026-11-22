---
title: Business hours
description: Tell RelayDesk when your team is around, so customers get an away message when you're closed, SLA clocks can skip nights and weekends, and reports can count working time only.
keywords: opening hours, office hours, away message, out of office, greeting, time zone, holidays, closed
---

Business hours are your team's weekly opening times. RelayDesk uses them in six places:

| Where | What changes |
| --- | --- |
| [Away message](#away-message) | Customers who write while you're closed get an automatic reply. |
| [Website chat](#website-chat) | The chat says you're away and when you're back. |
| [SLA policies](/docs/automation/sla-policies#business-hours) | Policies set to count business hours only don't use up time while you're closed. |
| [Analytics and reports](/docs/insights/metrics#business-hours) | **Business hours only** shows response and resolution times counting open hours only. |
| [Automation rules](/docs/automation/rules#conditions) | The **Business hours** condition is **Open** or **Closed**. |
| [Greeting](#greeting) | When an away message goes out, the greeting doesn't. |

With business hours off, RelayDesk treats you as always open: no away messages, and every clock counts around the clock.

## Set your hours

:::steps
### Check your time zone

Hours are read in your workspace's time zone. New workspaces start on **Africa/Nairobi**, so if your team is elsewhere, change **Time zone** in **Settings → General** first. The same time zone is used for reports and dates. Daylight saving is handled for you.

### Turn on set hours

Open **Settings → Business hours** and turn on **We keep set hours**. The card's description repeats the time zone, like *When your team is around, in Africa/Nairobi time*.

### Choose the days and times

Tick the days you're open and set an opening and a closing time for each. Unticked days show as **Closed**. The week starts on Monday.

### Save

Choose **Save changes**.
:::

Mlima Coffee's hours, in Nairobi time:

| Day | Hours |
| --- | --- |
| Monday to Friday | 08:00 to 18:00 |
| Saturday | 09:00 to 14:00 |
| Sunday | Closed |

Each day has one opening time and one closing time, and must close after it opens (otherwise you'll see *Each day has to close after it opens*). That means you can't split a day around a lunch break, or set hours that run past midnight. You're open from the opening minute up to, but not including, the closing minute: Saturday 13:59 is open and 14:00 is closed.

Changes apply from the moment you save. Deadlines already set on conversations and response times already recorded for reports keep the hours that applied when they were worked out.

### Holidays and closures

There's no calendar of holidays or one-off closures. For a public holiday, either untick the day for that week and tick it again afterwards, or keep a switched-off [rule](/docs/automation/rules#public-holiday-reply) with a holiday message and turn it on the evening before. Unticking the day also stops SLA clocks for it; a rule doesn't.

## Away message {#away-message}

An automatic reply for customers who write while you're closed.

1. In **Settings → Business hours**, under **Away message**, turn on **Send an away message**. It needs **We keep set hours** to be on.
2. Write the message, up to 1,000 characters. Say when you're back: Mlima Coffee's reads *Thanks for writing to Mlima Coffee! We're offline right now. We're around Monday to Friday 8am–6pm and Saturday 9am–2pm (Nairobi time), and we'll reply as soon as we're back.*
3. Choose **Save changes**.

How it behaves:

- It goes out on every channel, whenever a customer's message arrives outside your hours, in a new conversation or an existing one.
- Each conversation gets it at most once every 12 hours, so a customer sending five messages at night gets one reply.
- Blocked customers never get it.
- It's sent as RelayDesk, marked **Sent automatically**. It doesn't count as your team's reply: SLA clocks keep running and the conversation still waits for you. It doesn't trigger [rules](/docs/automation/rules) either.

## Greeting {#greeting}

An automatic first reply to new conversations, also in **Settings → Business hours**:

1. Under **Greeting**, turn on **Greet new conversations**.
2. Write the message, up to 1,000 characters.
3. Choose **Save changes**.

It's sent once, right after the customer's first message, on every channel. The greeting doesn't need business hours, but the two don't stack: when you're closed and the away message is on, a new conversation gets the away message instead. Like the away message, it doesn't count as a reply.

## Website chat {#website-chat}

The chat shows whether someone is around before a visitor writes:

| When | The chat says |
| --- | --- |
| Within your hours, and someone in the inbox is online in RelayDesk | **We're online**, with the reply time set for the inbox, like *Typically replies in a few minutes*. |
| Within your hours, but nobody in the inbox is online | **Leave us a message** |
| Outside your hours | **We're away right now**, and when you're back: *Back tomorrow at 8:00 AM*. |

Opening times are shown in the visitor's own time zone. Once a chat is under way, a visitor who writes while you're closed also sees a note in the conversation: *We're away right now. Leave a message and we'll get back to you tomorrow at 8:00 AM.* See [Website chat](/docs/channels/website-chat).

## Business hours elsewhere

- **SLA policies.** With **Only count business hours** on, a one-hour target for a message sent at 17:30 on a Friday falls due at 09:30 on Saturday at Mlima Coffee. See [Business hours and SLAs](/docs/automation/sla-policies#business-hours).
- **Analytics and reports.** Every response and resolution time is recorded twice: in calendar time, and counting only the open hours at the time. The **Business hours only** switch on Analytics and Reports shows the second. See [Metrics](/docs/insights/metrics#business-hours).
- **Automation rules.** *Business hours is Closed (outside hours)* is checked when the rule runs. Mlima Coffee uses it to give after-hours WhatsApp chats to Kevin, who covers weekends.

## Troubleshooting

:::accordion The away message went out during opening hours
Check the time zone in **Settings → General**: new workspaces start on Africa/Nairobi time. Then check the day's times in **Settings → Business hours**, remembering that the closing minute itself counts as closed.
:::

:::accordion I can't turn on the away message
It needs **We keep set hours** on. Turn that on, set your days, and the away message switch becomes available.
:::

:::accordion A customer wrote twice at night but only got one away message
That's on purpose: each conversation gets the away message at most once every 12 hours.
:::

:::accordion The chat says we're away during opening hours
Outside opening hours it always does. During them, it says **Leave us a message** when nobody in that inbox is online in RelayDesk: someone needs RelayDesk open with their status set to Online.
:::

## Related

:::cards
- icon:hourglass [SLA policies](/docs/automation/sla-policies): Targets that can count business hours only.
- icon:route [Automation rules](/docs/automation/rules): Use **Business hours** as a condition.
- icon:settings [Workspace settings](/docs/workspace/settings): Time zone, auto-assignment, surveys and auto-resolve.
- icon:message-circle [Website chat](/docs/channels/website-chat): Everything the chat shows visitors.
:::
