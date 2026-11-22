---
title: Customer satisfaction
sidebarTitle: Satisfaction
description: The 1 to 5 survey customers get after a conversation is resolved, on each channel, and the report with every rating and comment.
keywords: csat, survey, rating, feedback, customer satisfaction score, comments, csat_submitted
---

When a conversation is resolved, RelayDesk asks the customer to rate the help they got, from 1 to 5, with room for a comment. The answers show in the conversation, on the customer's profile, in [Analytics](/docs/insights/analytics) and [Reports](/docs/insights/reports), and in a report of their own.

## Turn surveys on or off

Surveys are on in new workspaces. To change that, or the question, go to **Settings → General** and find **Satisfaction surveys**:

- **Send a survey when a conversation is resolved** turns them on or off.
- **Question** is what customers are asked, up to 200 characters. It starts as *How would you rate the help you got today?*

Choose **Save changes**. The change applies to conversations resolved from then on.

## When a survey is sent

A conversation gets a survey once, about 20 seconds after it's resolved. The pause leaves time for **Undo**: if someone resolves a conversation by mistake and undoes it straight away, the customer isn't asked. A survey goes out only when:

- Surveys are on.
- Your team replied in the conversation at least once, as a teammate or through the API. A conversation resolved without an answer isn't surveyed.
- The customer isn't [blocked](/docs/customers#block-a-customer).
- The channel can still take a message. WhatsApp, Messenger and Instagram only accept one within 24 hours of the customer's last message (7 days on Messenger and Instagram with the human agent tag).
- The conversation is still resolved when the 20 seconds are up.

Conversations closed by [auto-resolve](/docs/automation/auto-resolve) are surveyed the same way, though the survey can take a few minutes to go out. Reopening and resolving a conversation again doesn't send a second survey.

## What customers see

| Channel | The survey |
| --- | --- |
| **Website chat** | The question appears in the chat with five faces. Picking one opens an optional comment box and **Send feedback**. Afterwards the chat shows *Thanks for letting us know* and the rating they gave. |
| **Email, WhatsApp, Messenger, Instagram** | A message with the question and a link: *How would you rate the help you got today? It takes a few seconds:* followed by the link. |

The link opens a survey page on your RelayDesk address, with your workspace's name, *About conversation #42 with Baraka*, the question, the five faces and **Anything you'd like to add? (optional)**. It uses your [help center's](/docs/help-center#branding) accent color, and asks search engines not to index it.

Survey messages are marked **Sent automatically** in the conversation. They don't count as a reply and don't trigger [rules](/docs/automation/rules).

## The scale

| Rating | Label | Counts as |
| --- | --- | --- |
| 1 | Terrible | Bad or terrible |
| 2 | Bad | Bad or terrible |
| 3 | Okay | Okay |
| 4 | Good | Good or amazing: satisfied |
| 5 | Amazing | Good or amazing: satisfied |

The **satisfaction score** everywhere in RelayDesk is the share of ratings that were 4 or 5. Comments are optional, up to 2,000 characters.

## Changing an answer

A survey stays open for 14 days after it's sent. On the survey page, a customer who has answered sees their rating and **Change my answer**; a new answer replaces the old one. In the website chat, the answer is final once sent. After 14 days the page says *This survey has closed*, and the customer is asked to reply to the conversation instead.

A rating counts for whoever was assigned to the conversation when the customer first answered, and on the date of that first answer.

## Where ratings show

- **In the conversation.** The survey message shows the answer, *Rated 4/5 · “Quick and kind”*, and the details panel has a **Rating** row.
- **On the customer's profile.** **Satisfaction** is the share of their ratings that were 4 or 5.
- **Analytics.** The **Satisfaction** card.
- **Reports, Team performance.** **Satisfaction** for each teammate and each channel.
- **Reports, Customer satisfaction.** Everything, below.
- **The API.** A [conversation's](/docs/api/conversations) `csat` field holds the rating, comment and when it was first given.

## The satisfaction report {#report}

Open **Reports** and choose the **Customer satisfaction** tab.

![The Customer satisfaction report for Mlima Coffee](/docs/satisfaction.webp)

Choose a period, then narrow it with **Inbox** (when you have more than one), **Team** (when you have teams) and **Agent**. **Clear filters** removes them. If surveys are turned off, a note at the top says so.

| Card | Shows |
| --- | --- |
| **Responses** | Ratings received in the period, and the change from the period before. |
| **Satisfaction score** | The share of 4 and 5 ratings, with its change in points: *↑ 3.5 pts vs previous 28 days*. |
| **Response rate** | The share of surveys sent in the period that have been answered: *57 of 92 surveys answered*. |
| **Average rating** | The mean rating out of 5, and the most common answer: *Out of 5 · most often “Amazing”*. |

**Ratings** shows how many of each rating came in; click one to list only those. **Satisfaction over time** stacks each day's ratings as *Good or amazing*, *Okay* and *Bad or terrible*.

**Responses** lists every rating, newest first, 25 at a time with **Newer** and **Older**: the customer, the rating, their comment, the teammate it counted for, and the conversation, which opens in the inbox. Turn on **Only with comments** to read only the ones with something to say.

Agents see ratings for the inboxes they're a member of; admins see them all. Exactly how each number is worked out is on [Metrics](/docs/insights/metrics).

### Export {#export}

**Export CSV** downloads the ratings in the report, newest first, with the period and every filter applied, including a chosen rating and **Only with comments**. It's named after the period's first day, like `relaydesk-satisfaction-2026-10-25.csv`, and holds up to 20,000 ratings, with these columns:

`Date`, `Rating`, `Rating label`, `Comment`, `Customer`, `Customer email`, `Agent`, `Inbox`, `Conversation` and `Link`.

Dates are in your workspace's time zone, like `2026-11-21 09:41`. `Link` opens the conversation in RelayDesk.

## The csat_submitted webhook {#webhook}

To act on ratings as they come in, subscribe a [webhook](/docs/webhooks) to [`csat_submitted`](/docs/webhooks/events/csat-submitted). It's sent every time a customer answers, including when they change their answer, with the conversation's `conversationId` and `conversationNumber`, the `rating` from 1 to 5, and the `comment` (or `""`).

Mlima Coffee posts every 1 or 2 rating to a Slack channel so the team lead can call the customer the same day. The [low ratings recipe](/docs/cookbook/low-ratings) shows how.

## Related

:::cards
- icon:mood-sad [Follow up low ratings](/docs/cookbook/low-ratings): Get an alert for every unhappy customer.
- icon:report-analytics [Reports](/docs/insights/reports): Satisfaction per teammate and per channel.
- icon:math-function [Metrics](/docs/insights/metrics): How the satisfaction score and response rate are worked out.
- icon:settings [Workspace settings](/docs/workspace/settings): Where surveys are turned on and the question is set.
:::
