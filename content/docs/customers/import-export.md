---
title: Import and export customers
sidebarTitle: Import and export
description: Bring a customer list into RelayDesk from a CSV file, exactly how each column and row is read and matched, and export your customers to a spreadsheet.
keywords: csv, import contacts, export contacts, spreadsheet, excel, bulk upload, migrate customers
---

Import a CSV file to add customers before they write to you, or to update the ones you have: a list from your shop, a spreadsheet of wholesale accounts, or an export from another help desk. Export gives you every customer as a CSV file you can edit and import back.

Admins can import. Everyone can export the customers they can see.

## Import a file

:::steps
### Open the import

On the **Customers** page, choose **Import**.

### Choose the file

Drop a CSV file on the dialog, or click to choose one. Spreadsheet files (`.xlsx`, `.xls`, `.numbers`, `.ods`) need saving as CSV first.

### Check the preview

Before anything is saved, **How the columns will be used** lists each column and what it becomes: a field like **Email**, a **Custom field**, or **Skipped** with the reason. If some rows can't be imported, it says how many will be skipped.

### Import

Choose **Import 250 customers** (with your number). When it's done, you see what happened, like *Added 212 new customers, updated 31, 7 already up to date.*, and a list of any rows that were skipped and why.
:::

**Download a sample file** in the dialog gives you a small file in the right shape:

```text title="relaydesk-customers-sample.csv"
name,email,phone_number,company,location,identifier,plan
Amina Hassan,amina@example.com,+254 712 345 678,Kahawa Traders,"Mombasa, Kenya",CUS-1001,Wholesale
Juma Mwangi,juma@example.com,,,Nairobi,CUS-1002,Retail
```

## File format

- **CSV with column names in the first row.** Every other row is one customer. Blank lines are ignored.
- **Up to 10,000 customers and 4 MB per file.** Split bigger lists into several files.
- **Commas, semicolons or tabs** between columns. RelayDesk works out which from the first row, so files saved by spreadsheets set up for other countries work too.
- **UTF-8**, with or without a byte order mark, **or Windows-1252**, which is what Excel's plain “CSV” option saves.
- **Standard CSV quoting.** Put a value in double quotes when it contains the separator, like `"Mombasa, Kenya"`, and double any quote inside it. Line breaks inside quotes are kept.
- Spaces around values are trimmed. A `'` in front of a value starting with `=`, `+`, `-` or `@` is removed, since exports (RelayDesk's included) add it to stop spreadsheets running formulas.

## Columns {#columns}

Columns are recognized by name, ignoring case, spaces and punctuation: `Email`, `E-mail`, `email_address` and `Email Address` all mean the email address.

| Field | Column names it recognizes |
| --- | --- |
| **Name** | `name`, `full name`, `fullname`, `contact name`, `customer name`, `customer`, `display name` |
| **First name** | `first name`, `firstname`, `given name` |
| **Last name** | `last name`, `lastname`, `surname`, `family name` |
| **Email** | `email`, `email address`, `e-mail`, `mail`, `customer email` |
| **Phone** | `phone`, `phone number`, `phone no`, `mobile`, `mobile number`, `mobile phone`, `cell`, `telephone`, `tel`, `whatsapp`, `whatsapp number` |
| **Company** | `company`, `company name`, `organization`, `organisation`, `business`, `business name` |
| **Location** | `location`, `region` |
| **City** | `city`, `town` |
| **Country** | `country` |
| **Customer ID** | `identifier`, `id`, `external id`, `customer id`, `user id`, `uid` |
| **RelayDesk ID** | `relaydesk id`, from a RelayDesk export |

- **Any other column becomes a custom field** named after the column (its first 40 characters), like `Plan` or `Delivery day`.
- **Columns RelayDesk works out itself are skipped**: `conversations`, `open`, `blocked`, `last activity`, `last activity (UTC)`, `created (UTC)`, `created at` and `updated at`. That's what lets you import an export back.
- **Name** comes from **First name** and **Last name** when there's no name column, and **Location** from **City** and **Country** (*Mombasa, Kenya*) when there's no location column.
- If two columns mean the same field, the first one is used and the other skipped. Columns without a name are skipped, and so is a second custom column with the same name.

A file needs at least one column that identifies people: a name, first name, email, phone, customer ID or RelayDesk ID. Otherwise you'll see *We couldn't find a name, email, phone or ID column. The first row of the file should have the column names.*

Here's a list of Mlima Coffee wholesale accounts:

```text title="wholesale-accounts.csv"
Customer ID,First name,Last name,Email,Phone,Company,City,Country,Plan,Delivery day
MC-2041,Amina,Hassan,amina@example.com,+254 712 345 678,Kahawa Traders,Mombasa,Kenya,Wholesale 10 kg,Tuesday
MC-2057,Otieno,Ouma,otieno@example.net,+254 733 902 114,Savanna Co-working,Nairobi,Kenya,Office 5 kg,Monday
```

Amina is imported as **Amina Hassan**, in **Mombasa, Kenya**, with custom fields **Plan** and **Delivery day**.

## How each row is read

Each row is checked on its own. A row with a problem is skipped and listed after the import; the rest are imported.

| Value | Rules |
| --- | --- |
| Email | Must look like an email address, up to 200 characters. Stored in lower case. |
| Phone | Cleaned to digits and a leading `+`, up to 20 characters, and needs at least 6 digits. `+254 712 345 678` becomes `+254712345678`. |
| Customer ID | Up to 120 characters. |
| Name, company, location | Up to 120 characters each. |
| Custom fields | Values up to 500 characters, and up to 30 fields per customer; columns past the 30th are ignored. |
| The row as a whole | Needs at least a name, email, phone number, customer ID or RelayDesk ID. |

> [!TIP]
> Write phone numbers with the country code, like `+254 712 345 678`. That's how WhatsApp numbers are stored, so the customer is matched when they message you on WhatsApp. `0712 345 678` is a different number to RelayDesk.

## Matching existing customers {#matching}

Each row updates an existing customer when it matches one, and creates a new customer when it doesn't. RelayDesk looks for a match in this order:

1. **RelayDesk ID**, from an export. Exact, and only within your workspace.
2. **Customer ID.**
3. **Email address**, in any case.
4. **Phone number**, but only when nothing in the row says it's someone else. Families and shops share numbers, so a row with a different customer ID or email address than the customer with that phone becomes a new customer instead.

When it updates a customer:

- **Values in the file replace what's stored, and empty cells leave it alone.** An import can add and change details, but it can't clear them.
- **Custom fields are added to the ones the customer has**; a field in the file replaces the stored field with the same name.
- **Rows about the same person are combined.** Two rows with the same email address make one customer, with the later row's values winning.
- If two customers share the email address or phone number in a row, the one who wrote to you most recently is updated.

Some rows are skipped rather than guessed at:

| Message | Why |
| --- | --- |
| *amina@example.com belongs to the customer with ID “MC-2041”, not “MC-9999”.* | The row's email address belongs to a customer with a different customer ID. |
| *amina@example.com is already used by another customer.* | The row matched one customer (by ID) but its email address belongs to another. |
| *Customer ID “MC-2041” already belongs to another customer.* | The row matched one customer but its customer ID belongs to another. |
| *“amina@” isn't a valid email address.* | |
| *“12” doesn't look like a phone number.* | Fewer than 6 digits. |
| *Customer IDs can be up to 120 characters.* | |
| *“4821” isn't a RelayDesk ID.* | The RelayDesk ID column has something that isn't one. |
| *Needs at least a name, email, phone number or customer ID.* | |

Row numbers count the column names as row 1, the way a spreadsheet does. The first 100 problems are listed. Fix those rows and import the file again: customers already added are matched, not duplicated.

## Good to know

- **Saving is all or nothing.** Rows are checked first, then every good row is saved in one go. If the save fails, for example because someone changed the same customers at that moment (*Some of these customers changed while the file was importing. Try again.*), nothing from the file is saved.
- **Imports are quiet.** They don't send `contact_created` or `contact_updated` [webhooks](/docs/webhooks/events), so a big file can't flood your endpoint, and they don't run [rules](/docs/automation/rules).
- **Imported customers aren't contacted.** Importing a customer doesn't send them anything.
- Blocked status isn't imported. Block customers on their [profile](/docs/customers#block-a-customer).

Other things you might see:

| Message | What to do |
| --- | --- |
| *That's a spreadsheet file. Save it as CSV first (File → Save as → CSV), then choose the CSV.* | Save as CSV in your spreadsheet app. |
| *That file is 5.2 MB. Import up to 4 MB at a time; split bigger lists into several files.* | Split the file. |
| *That's 12,000 customers. Import up to 10,000 at a time.* | Split the file. |
| *That file is empty.* / *The file only has column names, no customers.* | Check you exported the right sheet. |

## Export {#export}

On the **Customers** page, choose **Export CSV**. You get `customers-2026-11-21.csv` (with today's date), with every customer you can see, sorted by name. Agents get the customers in their inboxes, plus those with no conversations yet.

| Column | What's in it |
| --- | --- |
| `RelayDesk ID` | The customer's ID in RelayDesk. |
| `Name` | Blank for customers who never gave a name. |
| `Email`, `Phone`, `Company`, `Location` | Their details. |
| `Identifier` | Your customer ID for them. |
| One column per custom field | In alphabetical order, blank for customers without that field. |
| `Conversations`, `Open` | How many conversations they've had, and how many aren't resolved. |
| `Blocked` | `yes` or `no`. |
| `Last activity (UTC)`, `Created (UTC)` | ISO 8601 times, like `2026-11-21T08:19:39.046Z`. |

Values starting with `=`, `+`, `-` or `@` get a `'` in front, so a spreadsheet shows them instead of running them as formulas.

### Edit and import back

An export is ready to import: change what you need in a spreadsheet, save as CSV and import it. The `RelayDesk ID` column matches every row to the same customer exactly, and the counting columns are skipped. Remember that an empty cell doesn't clear a value.

To get conversations and messages out, use the [API](/docs/api/conversations), or the [nightly export recipe](/docs/cookbook/nightly-export). Reports and ratings have their own CSV exports: see [Reports](/docs/insights/reports#export) and [Satisfaction](/docs/insights/satisfaction#export).

## Related

:::cards
- icon:users [Customers](/docs/customers): Profiles, custom fields, merging and blocking.
- icon:refresh [Sync customers](/docs/cookbook/sync-customers): Keep customers in step with your own system through the API.
- icon:braces [Customers API](/docs/api/contacts): Create, find and update customers one at a time.
:::
