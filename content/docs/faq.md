---
title: Frequently asked questions
sidebarTitle: FAQ
description: Short answers to the questions support teams ask most about RelayDesk, from reply windows and auto-assignment to duplicate customers and missing notifications.
keywords: faq, questions, help, troubleshooting, why, how do I
---

:::accordion Why can't I reply to a WhatsApp, Messenger or Instagram conversation?
These channels only accept replies for a while after the customer's last message: 24 hours, or 7 days on Messenger and Instagram if your Meta app is approved for the human agent tag. When the window has closed, the reply box says so and turns off. On WhatsApp, choose **Send a template** to reach the customer with an approved template. On Messenger and Instagram, you can reply as soon as the customer writes again. Private notes work at any time. See [Reply windows](/docs/channels#reply-windows).
:::

:::accordion Why wasn't a new conversation assigned to anyone?
Auto-assignment only gives conversations to teammates who work in the inbox, are set to **Online**, have RelayDesk open, and are under your limit for open conversations per person, if you set one. If the conversation has a team that assigns automatically, only that team's members count. It also needs **Assign new conversations automatically** on, both in **Settings → General** and in the inbox. When nobody qualifies, the conversation waits in **Unassigned**. See [Auto-assignment](/docs/inbox/assignment#auto-assignment).
:::

:::accordion What's the difference between pending and snoozed?
**Pending** means you've answered and you're waiting for the customer; the conversation stays on the **Pending** tab until they write. **Snoozed** hides a conversation until a time you choose, then puts it back in **Open** by itself, even if the customer never writes. Both open again straight away when the customer replies. See [Statuses](/docs/inbox/conversations#statuses).
:::

:::accordion A customer wrote again after we resolved their conversation. Where did it go?
On email, a reply in the same thread reopens the resolved conversation. On website chat, WhatsApp, Messenger and Instagram, the customer's next message starts a new conversation with a new number. Either way, the customer panel lists their earlier conversations under **Previous conversations**. A muted conversation doesn't reopen.
:::

:::accordion Can customers see private notes?
No. Notes never leave RelayDesk: they aren't shown in the website chat, emailed, or sent on WhatsApp, Messenger or Instagram. Activity lines, labels and assignments are internal too. Developers should know that notes do appear in the API and in [`message_created`](/docs/webhooks/events/message-created) webhooks, with `type` set to `note`.
:::

:::accordion Why does the same customer show up twice?
Each channel knows people by its own ID, and RelayDesk only joins them up when it can trust the match: an email address on email, a phone number on WhatsApp, or a customer ID from your website's signed-in visitors. An email typed into the website chat isn't trusted, because anyone can type anyone's address, and Messenger and Instagram don't share an email or phone number at all. When two profiles share an email or phone, the customer panel offers **Merge**. See [Customers](/docs/customers).
:::

:::accordion How do I find a conversation by its number?
Type `#42` in the search box, or open `{{BASE_URL}}/inbox?c=42`. Click the number in a conversation's header to copy a link to it. The API takes the number too: `/api/v1/conversations/42`.
:::

:::accordion Why didn't I get a notification?
Check **Settings → Notifications**: each kind of notification has its own switch. You're never notified about your own actions, muted conversations don't notify anyone when the customer writes, and new conversations only notify the people who work in that inbox, or the assignee if auto-assignment picked someone. Sounds and desktop alerts also need RelayDesk open in a browser tab. See [Notifications](/docs/inbox/notifications).
:::

:::accordion Can I undo resolving a conversation?
Yes: choose **Undo** in the message that appears after you resolve, or **Reopen** in the conversation's header at any time. To reopen several at once, select them on the **Resolved** tab and choose **Reopen**. A satisfaction survey that went out when you resolved it can't be taken back.
:::

:::accordion Who can see which conversations?
Admins see every conversation in the workspace. Agents see the conversations in the inboxes they work in, which admins set in each inbox's **Who works in this inbox**. Teams don't limit what anyone can see; they're for routing and for the team views in the sidebar.
:::

:::accordion What happens if two of us answer the same conversation?
RelayDesk shows when a teammate has the conversation open, with their photo in the header, and warns you when they start typing a reply: "Achieng is replying right now, so check before you answer." It doesn't lock the conversation, so if you both send, the customer gets both replies.
:::

:::accordion Can I start a conversation on website chat, Messenger or Instagram?
No. You can write first by email, or on WhatsApp with an approved template, from **New conversation**. On website chat, Messenger and Instagram the customer starts the conversation. You can share your chat link, from **Settings → Inboxes → Website chat**, to invite people to write.
:::

:::accordion What files can we send and receive?
You can attach up to 10 files of up to 4 MB each to a reply or note. Each channel has its own limits on top: Instagram takes images, video, audio and PDFs, for example. Website chat visitors can send up to 5 files of up to 4 MB per message: images, PDFs, Word and Excel documents, text and CSV files, audio and short videos. Files customers send by email, WhatsApp, Messenger or Instagram are copied into RelayDesk with their message.
:::

:::accordion Does RelayDesk import our old emails?
No. Over IMAP, RelayDesk only imports mail that arrives after you connect the inbox, and a forwarding service only passes on new mail. Older emails stay in your mailbox. See [Email](/docs/channels/email).
:::

:::accordion What happens when we block a customer?
Open **Edit customer** with the pencil next to their name in the customer panel, and choose **Block customer**. Their messages are still kept, but new conversations from them start out resolved, nobody is notified, nothing is assigned, and they get no away messages, greetings or surveys. You can't start a new conversation with them until you choose **Unblock customer**.
:::

:::accordion Are drafts saved if I switch conversations?
Yes. What you type is saved for each conversation as you go, in your browser, and is there when you come back. Teammates don't see your drafts, and they don't follow you to another computer.
:::

:::accordion How do I stop getting new conversations for a while?
Set your availability to **Busy** or **Offline** from the menu at the top of the inbox. Auto-assignment skips you, and you keep the conversations you already have. Closing RelayDesk has the same effect on auto-assignment within about a minute and a half.
:::

:::accordion Can I delete a conversation?
Not on its own. An admin can delete a customer from their profile in **Customers**, which deletes their notes and every conversation with them, or delete an inbox, which deletes every conversation in it. Neither can be undone.
:::

:::accordion Can I use RelayDesk on my phone?
Yes, in your phone's browser. On a small screen, the conversation list and the open conversation take turns, the menu button at the top left opens the sidebar, and the details panel opens from a button in the conversation's header.
:::
