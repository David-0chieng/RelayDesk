---
title: Customers
description: One profile per customer with every conversation across your channels, their details, your team's notes and custom fields. How profiles are matched, merged, blocked and deleted.
keywords: contacts, profiles, crm, custom attributes, custom fields, merge duplicates, block, delete customer, customer id
---

Everyone who writes to you gets a customer profile, and so does anyone you add yourself. A profile holds their details, every conversation they've had with you on any channel, your team's private notes about them, and any custom fields you keep, like a wholesale customer's delivery day.

Open **Customers** in the sidebar to see them all. The same profile shows beside every conversation, on the **Customer** tab of the details panel, with **Open profile** to jump to the full page.

## Find a customer

The list shows each customer's name and email (or phone), location, how many conversations they've had and how many are still open, and when they were last active.

- **All**, **Waiting on us** and **Blocked** filter the list. *Waiting on us* means the customer has an open conversation where they wrote last.
- Sort by **Recent activity**, **Name** or **Newest customers**.
- The search box at the top looks through names, email addresses, phone numbers and companies. Press [[Ctrl]]+[[K]] (or [[⌘]]+[[K]]) to jump to it.

Admins see every customer. Agents see the customers who have written to an inbox they're a member of, plus customers who have no conversations yet, like ones added by hand. An agent who opens anyone else gets *This customer only talks to inboxes you're not in.*

## The profile

| Part | What it shows |
| --- | --- |
| Header | Name, **Customer since** date, and email, phone, company and location when known. **New conversation** starts an email or a WhatsApp conversation with them. |
| Customer ID and custom fields | Your own ID for them, and any [custom fields](#custom-fields). |
| Channels | Each way they've reached you. Email addresses and WhatsApp numbers are shown; a shield marks a website visitor who was [signed in and verified](/docs/chat/identity-verification). |
| Stats | **Conversations**; **Satisfaction**, the share of their ratings that were 4 or 5; and **Avg response**, the average time to your team's first reply across their conversations. |
| Conversations | Their 25 most recent conversations, with status. |
| Notes | Your team's [notes](#notes) about them. |

A customer with no name is shown by their email address, phone number, or as *Visitor*.

## How customers are created and matched {#matching}

RelayDesk tries to keep one profile per person, without ever joining two people by mistake. When a message arrives, it looks for the customer in this order:

1. **The same address on the same inbox.** Someone who has written to this inbox before from the same email address, WhatsApp number, Messenger or Instagram account, or website chat visitor is the same customer.
2. **Your customer ID.** A website visitor who's [signed in and verified](/docs/chat/identity-verification) is matched to the customer with the same **Customer ID**.
3. **Email or phone, on email and WhatsApp.** A new email or WhatsApp sender whose address or number already belongs to a customer (from an import, the API or another inbox) joins that customer. The channel proves the address, so it's safe. If several customers share it, the oldest profile wins.
4. **Otherwise, a new customer.**

Website chat is the exception to step 3. Anyone can type any email address into a chat, so a visitor who gives `amina@example.com` gets a profile of their own, even if Amina is already a customer. Your team sees the possible duplicate on the profile and can [merge](#merge-duplicates) them. Messenger and Instagram don't share email addresses or phone numbers, so a customer's first message there also starts a new profile.

When a known customer writes again, details RelayDesk didn't have yet are filled in from the channel: a name, email address or phone number. Nothing your team typed is overwritten. Profile pictures from Messenger and Instagram are kept up to date.

### Adding customers yourself

- **Add customer** on the Customers page, for someone who called or walked in. Only **Name** is required; **Email**, **Phone**, **Company** and **Location** are optional. An email address that another customer already has is refused: *A customer with this email already exists.*
- [Import a CSV file](/docs/customers/import-export), up to 10,000 customers at a time (admins).
- The [API](/docs/api/contacts/create), for example when someone signs up on your website.

## Edit a customer's details

Choose the pencil next to their name to open **Edit customer**. You can change **Name**, **Email**, **Phone**, **Company**, **Location**, **Customer ID** and the custom fields, then **Save**. Everyone on your team sees the change straight away.

- **Phone** numbers are cleaned to digits and a leading `+`: `+254 712 345 678` is stored as `+254712345678`.
- **Customer ID** is your ID for them in your shop or app, up to 120 characters. No two customers can share one: *Another customer already has this ID.* It's what imports, the API and verified website visitors match on.
- Names, companies and locations can be up to 120 characters.

Each save sends a [`contact_updated`](/docs/webhooks/events/contact-updated) webhook.

## Custom fields {#custom-fields}

Custom fields hold anything else you want to know at a glance: a subscription plan, a wholesale account's delivery day, the café's branch. In **Edit customer**, choose **Add a field** and fill in a name and a value, like `Plan` and `Wholesale 10 kg`.

- A customer can have up to 30, with names up to 40 characters and values up to 500. Values are text.
- They show on the profile and next to every conversation with the customer.
- A [CSV import](/docs/customers/import-export) turns any column it doesn't recognize into a custom field, and an export writes one column per field.
- Through the API, they're `customAttributes`. An update through the API replaces all of a customer's fields, so send the ones you want to keep. See [Update a customer](/docs/api/contacts/update).

## Notes {#notes}

Notes are for your team only, and they stay with the customer across all their conversations: *Prefers deliveries after 10am. Gate code 4412.* Choose **Add note** on the profile, write it (up to 5,000 characters) and choose **Save note**, or press [[Ctrl]]+[[Enter]].

Each note shows who added it and when. You can delete your own notes; admins can delete anyone's. The profile shows the 100 most recent.

Notes on a customer are different from [private notes](/docs/inbox/replies) in a conversation, which belong to that one conversation.

## Merge duplicates {#merge-duplicates}

When another customer has the same email address or phone number, the profile says so: *Another customer, Amina Hassan, has the same email.* Choose **Merge** to fold that customer into the one you're looking at.

What a merge does:

- Their conversations, channels, notes and satisfaction ratings move to the profile you're on.
- Details missing on this profile are filled from the other one: name, email, phone, company, location, picture and Customer ID. Where both have a value, this profile's value is kept.
- Custom fields are combined; where both have the same field, this profile's value wins.
- If either was blocked, the merged customer is blocked.
- The other profile is deleted.

A merge can't be undone. Anyone who can see both customers can merge them, and it sends a [`contact_updated`](/docs/webhooks/events/contact-updated) webhook with `merged` in `changed` and the removed profile's ID in `mergedContactId`.

The **Merge** button only appears for customers that share an email address or phone number. To merge two profiles that don't, give them the same email address first.

When a website visitor who chatted as a guest signs in on your site with [identity verification](/docs/chat/identity-verification), their guest chat is moved to their signed-in profile automatically.

## Block a customer {#block-a-customer}

For spam or abuse, open **Edit customer** and choose **Block customer**. From then on:

- Their messages are still kept, but don't reach anyone: new conversations start resolved, and messages in existing ones don't reopen them or notify anyone.
- They get no automatic replies: no greeting, away message, satisfaction survey or website chat follow-up email.
- Your team can't start a new conversation with them.

Blocked customers have their own **Blocked** tab. To undo it, open **Edit customer** and choose **Unblock customer**.

## Delete a customer {#delete-a-customer}

Admins can delete a customer from the bottom of their profile: **Delete the customer and all their conversations**. Their profile, notes, and every conversation with them, including messages, attachments and ratings, are deleted. It can't be undone, and no webhook is sent.

Use it when someone asks you to erase their data. See [Privacy](/docs/workspace/privacy) for exactly what's removed.

## With the API

The [customers API](/docs/api/contacts) lists, finds, creates, updates and deletes customers, and the `contact_created` and `contact_updated` [webhooks](/docs/webhooks/events) tell you when they change. Look a customer up by your own ID with [List customers](/docs/api/contacts/list) and `identifier`.

## Related

:::cards
- icon:file-import [Import and export](/docs/customers/import-export): Bring in a customer list from a spreadsheet, shop or another help desk.
- icon:id-badge-2 [Identity verification](/docs/chat/identity-verification): Match signed-in website visitors to their profile.
- icon:refresh [Sync customers](/docs/cookbook/sync-customers): Keep profiles in step with your own system.
- icon:lock [Privacy](/docs/workspace/privacy): What's stored about customers, and how to delete it.
:::
