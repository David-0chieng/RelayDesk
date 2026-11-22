---
title: Labels and folders
description: Tag conversations with shared labels to sort and report on them, and save the filters you use every day as personal folders in your sidebar.
keywords: labels, tags, folders, saved views, saved filters, sidebar, organize, categories
---

Labels and folders both help you find conversations, in different ways. A **label** is a tag on a conversation, like `delivery` or `wholesale`, that everyone shares. A **folder** is a saved set of filters, like "urgent conversations, waiting longest first", that only you see.

## Labels

### Create labels

Admins create labels in **Settings → Labels** with **New label**:

| Field | Notes |
| --- | --- |
| **Name** | Up to 40 characters. Names are unique, whatever their capitals: you'll see "There's already a label with that name." for a second `Refund`. |
| **Description** | Optional, up to 200 characters, to say when to use it. |
| **Colour** | One of ten colors, or any color with the picker. The preview shows how the label will look. |

The list shows each label with its description and how many open conversations have it. Renaming or recoloring a label changes it everywhere at once. Deleting a label removes it from every conversation that has it.

Start with a few broad labels for the reasons customers write to you. Mlima Coffee uses `billing`, `delivery`, `feedback`, `refund`, `subscription`, `vip`, `website` and `wholesale`.

### Label conversations

Anyone on the team can add and remove labels:

- On the details panel, under **Labels**, choose **Edit** and tick the labels you want.
- In the list, tick several conversations and choose **Label** to add one to all of them.
- [Macros](/docs/inbox/macros) and [automation rules](/docs/automation/rules) can **Add labels** and **Remove labels**. A rule can label every new conversation whose message mentions "refund", for example.

Each change shows in the conversation's activity, like "Faith Njeri added label refund".

### Find conversations by label

Every label has a view under **Labels** in the sidebar, with its count of open conversations. You can also pick one from **Label** in the [filters](/docs/inbox/conversations#filters), and combine it with other filters. In the list, each conversation shows up to two of its labels, and "+1" or more for the rest.

Labels also work as conditions in automation rules (**Labels** is, is not, is set, is not set), and as a filter in the API.

## Folders

A folder keeps a combination of filters one click away, under **Folders** in your sidebar. Mlima Coffee's team lead keeps three: "VIP customers", "Waiting longest" and "Urgent".

### Save a folder

:::steps
### Set up the list

Choose the view, status tab, filters, sort and search you want. For example: the **Open** tab, **Priority: Urgent**, sorted by **Waiting longest**.

### Choose Save as folder…

Open the filter menu and choose **Save as folder…**.

### Name it

Give it a name of up to 60 characters and choose **Save folder**. It appears under **Folders** in your sidebar.
:::

A folder remembers:

- the view under **Assigned to** (**Anyone**, **Me**, **Nobody (unassigned)** or **Mentions me**);
- the status tab;
- the **Inbox**, **Team**, **Label**, **Priority** and **Unread** filters;
- the sort;
- the search text.

Folders are personal: only you see your folders, and each teammate can have up to 50. They don't show counts in the sidebar.

### Change a folder

Open the folder, then use the arrow next to its title:

- **Save current filters to this folder** replaces what the folder saves with the filters you have now. When you've changed the filters, a **Save changes** button appears next to the title too.
- **Rename folder** changes its name.
- **Delete folder** removes it from your sidebar. The conversations stay where they are.

## Which one to use

| You want to | Use |
| --- | --- |
| Record what a conversation is about, for everyone and for reports | A label |
| Route or treat some conversations differently with rules | A label, set by a rule |
| Get back to the same filtered list quickly | A folder |
| Keep a list for yourself without changing anyone's view | A folder |

## With the API

Conversations have `labels` you can set with [Update a conversation](/docs/api/conversations/update), and [List conversations](/docs/api/conversations/list) can filter by `label`. [Get the workspace](/docs/api/workspace/get) lists your labels' IDs. Folders aren't part of the API.
