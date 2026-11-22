---
title: Automation rules
sidebarTitle: Rules
description: Route, label, prioritize and answer conversations automatically when something happens and your conditions match.
keywords: automation, triggers, conditions, actions, routing, workflows, auto label, auto assign
---

A rule says: **when** something happens to a conversation, **if** it matches your conditions, **then** do these actions. Mlima Coffee uses rules to send wholesale enquiries to the wholesale team, label refund requests, and hand after-hours WhatsApp chats to the teammate on weekend duty.

Admins manage rules in **Settings → Rules**. Every change a rule makes shows in the conversation's activity log with the rule's name, like *Automation “Tag refund requests” added label refund*, so your team can always tell why something happened.

## Create a rule

:::steps
### Start a new rule

Open **Settings → Rules** and choose **New rule**. Give it a **Name** that says what it does (up to 80 characters), like *Route wholesale enquiries*. The **Description** is optional.

### Pick when it runs

Under **When**, choose the event. Each rule listens for one event; see [Triggers](#triggers).

### Add conditions

Under **If (optional)**, choose **Add a condition**, then pick an attribute, a comparison and a value. With no conditions, the rule runs every time the event happens.

### Add actions

Under **Then**, pick what the rule does. Add more with **Add an action**; they run in the order listed.

### Save it

Leave **Rule is on** checked and choose **Save rule**. The rule applies to what happens from now on, not to conversations that are already there.
:::

The list in **Settings → Rules** sums up each rule in one sentence and shows how often it has run: *Ran 23 times, last 2h ago*. The switch turns a rule off without losing it. Deleting a rule doesn't undo anything: conversations it already changed stay as they are.

A rule can have up to 20 conditions and 20 actions, and each condition up to 20 values of 500 characters.

## Triggers

| When | Runs for | Doesn't run for |
| --- | --- | --- |
| **A conversation is created** | A customer's first message, which starts a new conversation on any channel. Conversations created through the API with `direction: "incoming"` count too. | Conversations your team starts, like an outgoing email or a WhatsApp template. |
| **A message is received or sent** | Every other message: the customer's later messages, a teammate's reply or private note, and replies or notes sent through the API. | The customer's first message (that's *A conversation is created*), activity lines, and automatic messages: greetings, away messages, survey requests, auto-resolve messages and messages sent by rules. |
| **A conversation changes** | A change to the status, assignee, team, priority, labels, mute or SLA policy, made by a teammate, a macro, the API, or a snooze ending. | Changes made by rules, and resolving (that's the next trigger). |
| **A conversation is resolved** | A conversation marked resolved by a teammate, a macro, the API or [auto-resolve](/docs/automation/auto-resolve). | Conversations a rule resolves. |

A customer writing into a pending or snoozed conversation reopens it, but that runs *A message is received or sent*, not *A conversation changes*.

## Conditions

Each condition compares one thing about the conversation with the values you give.

| Attribute | Comparisons | Values |
| --- | --- | --- |
| **Message text** | contains, doesn't contain, is, is not, starts with, is set, is not set | Words or phrases. Only filled in for the two message triggers. |
| **Message direction** | is, is not | **From the customer**, **From the team** or **Private note**. Only filled in for the two message triggers. |
| **Email subject** | contains, doesn't contain, is, is not, starts with, is set, is not set | Text. Empty on chat channels, which have no subject. |
| **Status** | is, is not | **Open**, **Pending**, **Snoozed** or **Resolved** |
| **Priority** | is, is not | **No priority**, **Low**, **Medium**, **High** or **Urgent** |
| **Inbox** | is, is not | One of your inboxes. |
| **Channel** | is, is not | **Website chat**, **Email**, **WhatsApp**, **Messenger** or **Instagram** |
| **Team** | is, is not, is set, is not set | One of your teams. |
| **Assignee** | is, is not, is set, is not set | A teammate. |
| **Labels** | is, is not, is set, is not set | A label. *Labels is vip* matches when vip is one of the conversation's labels. |
| **Customer email**, **Customer phone**, **Customer name** | contains, doesn't contain, is, is not, starts with, is set, is not set | Text, compared with the customer's profile. |
| **Business hours** | is | **Open (within hours)** or **Closed (outside hours)**, at the moment the rule runs. With [business hours](/docs/automation/business-hours) turned off, it's always open. |

How values are compared:

- Case doesn't matter: *contains “Refund”* matches “refund please”.
- In a text box, separate values with commas: `refund, money back, charged me twice`. The condition matches if **any** of them matches. Because the comma separates values, you can't match text that contains one.
- **is not** and **doesn't contain** with several values match only when **none** of them do.
- **is set** and **is not set** take no value: *Assignee is not set* means nobody is assigned.

### Combining conditions

From the second condition on, a small menu joins each condition to the ones above it with **and** or **or**. RelayDesk reads the list strictly from top to bottom, with no grouping:

```text
Message text contains "wholesale"
or  Email subject contains "wholesale"
and Channel is Email
```

That reads as *(the message mentions wholesale **or** the subject does) **and** it's an email*. Each join applies to everything above it, so put the conditions you'd want in brackets at the top.

## Actions

| Action | What it does |
| --- | --- |
| **Assign to** | Assigns the conversation to a teammate. Skipped if they can't work in the conversation's inbox (admins always can). |
| **Move to team** | Sets the conversation's team. If nobody is assigned and the team has **Assign this team's conversations automatically** on, [auto-assignment](/docs/inbox/assignment) then gets a chance to pick someone from the team. |
| **Add labels** | Adds one or more labels, keeping the ones already there. |
| **Remove labels** | Removes one or more labels. |
| **Change status to** | Sets **Open**, **Pending**, **Snoozed** or **Resolved**. **Snoozed** snoozes until the customer replies; to snooze for a set time, use **Snooze for (hours)**. |
| **Set priority to** | Sets the priority, or **No priority** to clear it. |
| **Snooze for (hours)** | Snoozes the conversation for 1 to 720 hours (30 days). A message from the customer wakes it early. |
| **Send a message** | Replies to the customer on the conversation's channel, up to 5,000 characters. It shows as **Sent automatically** in the conversation. On WhatsApp, Messenger and Instagram it only goes out within 24 hours of the customer's last message. |
| **Add a private note** | Adds a note only your team sees, up to 5,000 characters. |
| **Mute the conversation** | Messages from the customer stop notifying anyone and no longer reopen it. |
| **Apply SLA policy** | Gives the conversation an [SLA policy](/docs/automation/sla-policies) and works out its deadlines. |

Rules send messages and notes exactly as written. Variables like `{{contact.first_name}}` are filled in by [saved replies](/docs/inbox/saved-replies) and [macros](/docs/inbox/macros), not by rules, so write rule messages that read well for everyone.

A message from a rule isn't a reply from your team. It doesn't count as a first response for [SLA targets](/docs/automation/sla-policies) or [reports](/docs/insights/metrics), and the customer is still waiting after it.

## How rules run {#evaluation-order}

When an event happens, RelayDesk runs every rule that's on and listens for that event, a moment after the change is saved:

1. **Oldest rule first.** Rules run in the order they're listed in **Settings → Rules**, which is the order they were created. Editing a rule doesn't move it; to run one later, create it again and delete the old one.
2. **Every matching rule runs.** There's no “stop processing” option. If three rules match, all three act, and when two set the same thing, the later one wins.
3. **Conditions are checked once, before any rule acts.** Each rule sees the conversation as it was when the event happened. If the first rule adds the vip label, a second rule with *Labels is vip* doesn't match on the same event.
4. **Actions run in order.** If one can't be done, it's skipped and the rest still run. **Send a message** can't reach a WhatsApp customer more than 24 hours after their last message, for example, and **Assign to** fails for someone without access to the inbox.

For a new conversation, a few things have already happened when rules run: [auto-assignment](/docs/inbox/assignment) has assigned it if anyone suitable was online, the default SLA policy is set, and any greeting or away message is on its way. So *Assignee is not set* on a new conversation only matches when nobody was available.

### Loops

Rules can't set each other off. A change made by a rule never triggers another rule, and automatic messages never trigger message rules, so two rules that change the same conversation can't loop.

Changes made by people, [macros](/docs/inbox/macros) and the [API](/docs/api) do trigger rules. If a teammate sets a conversation to **High**, a rule on *A conversation changes* with *Priority is High* runs. If a rule sets it, it doesn't.

## Examples

The first four are in the [Mlima Coffee demo](/docs/self-hosting/demo), where you can open them in **Settings → Rules**.

### Route wholesale enquiries

Cafés and offices that buy beans every week should reach the wholesale team, with a faster SLA.

- **When:** A conversation is created
- **If:** Message text contains `wholesale, café supply, office coffee` **or** Email subject contains `wholesale`
- **Then:** Move to team **Wholesale**, Add labels **wholesale**, Apply SLA policy **Wholesale accounts**

![Mlima Coffee's wholesale rule open in the rule builder: when a conversation is created, if the message text or the email subject mentions wholesale, move it to the Wholesale team, add the wholesale label and apply the Wholesale accounts SLA policy](/docs/automation-rule.webp)

> [!IMPORTANT]
> Auto-assignment runs before rules. If it already gave the conversation to someone, **Move to team** changes the team but keeps that person. To make sure the right person gets it, add **Assign to** (Mlima Coffee would pick Achieng, who looks after wholesale accounts). If a kind of customer has an inbox of its own, like a separate wholesale email address, set **Route to team** on that inbox in **Settings → Inboxes** instead: auto-assignment then picks from the team from the start.

### Tag refund requests

- **When:** A message is received or sent
- **If:** Message direction is **From the customer** **and** Message text contains `refund, money back, charged me twice, double charge`
- **Then:** Add labels **refund**

The direction condition matters: without it, a teammate writing “your refund is on its way” would label the conversation too.

### WhatsApp after hours goes to Kevin

- **When:** A conversation is created
- **If:** Channel is **WhatsApp** **and** Business hours is **Closed (outside hours)**
- **Then:** Assign to **Kevin Mwangi**

### Raise the priority on urgent wording

- **When:** A message is received or sent
- **If:** Message direction is **From the customer** **and** Message text contains `urgent, asap, immediately`
- **Then:** Set priority to **High**

### Answer VIP customers first

- **When:** A message is received or sent
- **If:** Message direction is **From the customer** **and** Labels is **vip**
- **Then:** Set priority to **Urgent**

### Public holiday reply

Business hours have no holiday dates, so keep a rule like this switched off, and turn it on the evening before a public holiday:

- **When:** A conversation is created
- **If:** no conditions
- **Then:** Send a message: *We're closed today for the public holiday. We'll reply first thing tomorrow, and orders placed today go out then too.*

Don't add *Business hours is Closed*: on the holiday itself, your usual hours say you're open, so the rule wouldn't run. Turn off the regular [away message](/docs/automation/business-hours#away-message) while the rule is on, or customers who write that evening get both.

## Troubleshooting

:::accordion My rule didn't run
Check that it's on, and that the trigger is the right one: a customer's first message is *A conversation is created*, not *A message is received or sent*. Rules don't run for changes other rules make, for automatic messages, or for conversations that were there before you saved the rule. The rule's line in **Settings → Rules** shows when it last ran.
:::

:::accordion The rule moved the conversation to a team, but someone else still has it
Auto-assignment had already assigned it when the rule ran, and moving a conversation to a team doesn't unassign it. Add an **Assign to** action to the rule. See [Route wholesale enquiries](#route-wholesale-enquiries).
:::

:::accordion A second rule didn't see what the first one did
All the rules for an event check their conditions against the conversation as it was before any of them acted. Put both sets of actions in one rule.
:::

:::accordion The customer got {{contact.first_name}} instead of their name
Rules send text exactly as written. Take the variable out, or use a [macro](/docs/inbox/macros) when the message needs the customer's name.
:::

:::accordion Send a message did nothing on WhatsApp, Messenger or Instagram
Those channels only accept a reply within 24 hours of the customer's last message (7 days on Messenger and Instagram with the human agent tag). Outside that window the action is skipped, and the rule's other actions still run.
:::

## Related

:::cards
- icon:bolt [Macros](/docs/inbox/macros): The same actions, run by a person on one conversation or many.
- icon:hourglass [SLA policies](/docs/automation/sla-policies): Targets a rule can apply with **Apply SLA policy**.
- icon:calendar-time [Business hours](/docs/automation/business-hours): What the **Business hours** condition checks.
- icon:webhook [Webhooks](/docs/webhooks): Run your own code when a conversation changes.
:::
