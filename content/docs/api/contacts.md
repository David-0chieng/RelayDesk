---
title: Customers
description: Create, find, update and delete customer profiles, with your own IDs and custom fields, and see everything RelayDesk knows about someone.
keywords: contacts, customers, people, profiles, identifier, custom attributes, custom fields, crm sync, upsert, merge, block, delete, gdpr, erase
---

A customer is a person who has talked to you, or whom you've added. Keep their profiles in step with your own systems, with your own IDs and your own fields. The API calls customers *contacts*, in its paths, fields and webhook events, and these endpoints need the key's **Customers** permission.

:::endpoints contacts

:::

## One customer, many channels {#identity}

RelayDesk joins a person's conversations to one customer when it can tell they're the same person:

- **By email address.** An email from `amina@example.com` lands on the customer with that address, in any case.
- **By phone number.** A WhatsApp message from `+254712345678` lands on the customer with that number.
- **By your own ID.** A visitor signed in to your website's chat with [identity verification](/docs/chat/identity-verification) lands on the customer with their ID in `identifier`.

So a customer you [create](/docs/api/contacts/create) with an email address, a phone number and your ID is the same customer when they later write in on any of those. Two cases get a profile of their own instead. Website visitors who only type an email into the chat aren't matched by it, since anyone can type any address. Messenger and Instagram identify people by an ID of their own, not an email or phone. When a profile turns out to be someone you already know, your team can merge the two (see [Merging](#merging)).

## Your own IDs {#identifier}

`identifier` is your ID for the customer: the user ID from your shop, your CRM's contact ID. No two customers in a workspace can share one. Creating or updating a customer with an ID that's taken gets `400 validation_failed`, with `identifier` named in `fields`.

To find a customer by your ID, use `identifier` on [List customers](/docs/api/contacts/list). It matches exactly, so you get one customer or none.

## Custom fields {#custom-attributes}

`customAttributes` holds your own fields, as text: a plan, an account manager, a loyalty tier. A customer can have up to 30, with names up to 40 characters and values up to 500. Spaces around names and values are trimmed, and a field with an empty name is dropped. Your team sees them on the customer's profile in RelayDesk.

Updating `customAttributes` replaces all of them, so send the fields you want to keep along with the ones you change. `{}` removes them all.

## Keeping customers in step with your systems {#sync}

There's no single "create or update" call. Look the customer up by your ID first, then update or create them:

:::steps
### Look them up

`GET /api/v1/contacts?identifier=4821`. One result means they exist; none means they don't.

### Update them, or create them

[Update a customer](/docs/api/contacts/update) with the `id` you found, sending only what changed. Otherwise, [create a customer](/docs/api/contacts/create) with your ID in `identifier`.
:::

Creating also refuses an email address that another customer has, in any case. When that happens, look the customer up by `email` and decide whether it's the same person. Updating doesn't refuse one: both profiles then suggest [merging](/docs/customers#merge-duplicates), for your team to decide.

To add many customers at once, an admin can import a CSV file in RelayDesk instead; see [Import and export](/docs/customers/import-export). Imports don't send webhooks.

## Finding customers

[List customers](/docs/api/contacts/list) searches names, email addresses, phone numbers and companies with `q`, and looks up one customer with `identifier` or `email`. The `email` lookup is exact, in any case, but can find more than one customer, since website visitors can have a profile of their own with an address someone else uses.

Each customer in a list also has `conversationCount` and `openCount`. [Get a customer](/docs/api/contacts/get) returns much more: every channel they've used, their satisfaction ratings, their 25 most recent conversations, your team's notes on their profile, and other customers who might be the same person.

## Blocking

Set `blocked` to `true` to block a customer. Their messages are still kept, but they don't reopen conversations, notify anyone or get automatic replies, and new conversations from them start resolved. Starting a conversation with them gets `400 bad_request` until you set `blocked` back to `false`.

## Merging {#merging}

Merging two customers happens in RelayDesk, not through the API. When two customers share an email address or phone number, both the conversation's details panel and the customer's profile show "Another customer, Amina Hassan, has the same email" with a **Merge** button. Merging moves the other customer's channels, conversations, notes and ratings onto this one, fills in details this one is missing, and deletes the other.

You get a [`contact_updated`](/docs/webhooks/events/contact-updated) with `changed: ["merged"]` and the deleted customer's ID in `mergedContactId`. Point anything in your systems that used that ID at `contactId` instead.

## Deleting {#deleting}

[Delete a customer](/docs/api/contacts/delete) removes them with every conversation, message and note about them, for example when someone asks you to erase their data. It can't be undone, and no webhook is sent, so remove them from your own systems in the same step.

## The customer object

:::object Contact

:::

## Webhooks

[`contact_created`](/docs/webhooks/events/contact-created) tells you about each new customer, whether they wrote in for the first time or someone added them. [`contact_updated`](/docs/webhooks/events/contact-updated) tells you when a teammate or the API changes a customer's details, and after a merge. See [Webhooks](/docs/webhooks).
