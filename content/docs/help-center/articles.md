---
title: Help center articles
sidebarTitle: Articles
description: Write articles in Markdown, add images, save drafts, publish, choose their address and category, and see how many people read them and found them helpful.
keywords: knowledge base articles, markdown, editor, draft, publish, slug, url, images, views, helpful votes, feedback
---

Each article answers one question. Admins write and publish them from **Help center**, and they appear on your [help center](/docs/help-center) as soon as they're published.

## Write an article

:::steps
### Start a new one

In **Help center**, choose **New article**.

### Write it

Type the title at the top (up to 160 characters) and the article below. Use the toolbar or plain [Markdown](#formatting).

### Fill in the sidebar

Pick a **Category**, check the **Address**, and add a **Summary** if you'd like to choose the line shown under the title in lists. See [The sidebar](#sidebar).

### Save or publish

**Save draft** keeps it to your team. **Publish** puts it on the help center.
:::

Write the way you'd explain it to a customer in a chat: start with the answer, then the detail. Mlima Coffee's most read article, *Delivery areas, times and fees*, starts with a short summary and has a heading per delivery area.

## The editor

**Write** and **Preview** switch between the Markdown and the article as customers will see it, rendered by the same code as the help center.

The toolbar adds Markdown for you:

| Button | Adds |
| --- | --- |
| **Heading**, **Subheading** | `## ` or `### ` at the start of the line. |
| **Bold**, **Italic** | `**text**` or `_text_` around the selection. |
| **Link** | `[link text](https://)` for you to fill in. |
| **Bulleted list**, **Numbered list** | `- ` or `1. ` at the start of each selected line. |
| **Quote or tip** | `> ` at the start of each selected line. |
| **Code** | `` `text` `` around the selection. |
| **Add an image** | Uploads an image and adds it where your cursor is. See [Images](#images). |

[[Ctrl]]+[[S]] (or [[⌘]]+[[S]]) saves without changing whether the article is live. On a published article, that means your changes go live straight away.

The editor says *Unsaved changes* next to the title while you have some, and your browser asks before you leave the page with them.

## Formatting {#formatting}

Articles are written in Markdown, GitHub style:

```text title="Article body"
We deliver in Nairobi every weekday, and everywhere else in Kenya by courier.

## Nairobi

Orders placed before **11am** arrive the same day. Delivery costs KES 300,
and it's free over KES 4,000.

## Upcountry

Courier deliveries take 1 to 2 working days and cost KES 450.

> Not going to be home? Add a note at checkout and the rider will call
> about 10 minutes before arriving.
```

What you can use:

- **Headings.** `##` for sections and `###` below them. A single `#` heading shows at the same size as `##`, since the article's title is the page's main heading, and `####` and smaller all show at the `####` size.
- **Text**: paragraphs, `**bold**`, `_italic_`, `~~strikethrough~~` and `` `code` ``.
- **Lists**, bulleted or numbered, and **quotes** with `>`, which work well for tips.
- **Links.** `[Track your order](https://mlimacoffee.example/orders)`. Web links open in a new tab; `mailto:` and `tel:` links work too.
- **Tables**, in GitHub's pipe format, and **code blocks** fenced with three backticks.
- **Images**, with `![What it shows](link)`.
- A few HTML tags for small things: `<kbd>`, `<sup>`, `<sub>` and `<br>`.

Other HTML tags are stripped when the article is shown, and scripts never run. Articles with three or more `##` sections get an **On this page** list beside them on wide screens.

## Images {#images}

Choose **Add an image** and pick a PNG, JPG, GIF or WebP file up to 4 MB, or paste an image straight into the editor. It's uploaded and added as `![file name](link)`; change the text in the brackets to describe the picture.

The link is a long, signed address that can't be guessed. Anyone who has it can see the image, which is what lets help center readers see it.

## The sidebar {#sidebar}

| Field | What it's for |
| --- | --- |
| **Category** | Where the article is listed on the help center. A new article starts in your first category; **No category** keeps it out of the topic lists, though it can still be found by search. |
| **Address** | The last part of the article's link: `…/help/mlima-coffee/articles/delivery-areas-times-and-fees`. See [Addresses](#addresses). |
| **Summary** | Optional, up to 300 characters. Shown under the title in category lists and **Popular articles**, and used as the description in search engines and link previews. Left empty, the article's opening lines are used. |

Once an article has been saved, the sidebar also shows its views, how many readers found it helpful, when it was last saved, and **Delete article**.

## Addresses {#addresses}

A new article's address follows its title as you type: *Pause, skip or change your subscription* becomes `pause-skip-or-change-your-subscription`. Addresses use lower-case letters, numbers and dashes, up to 80 characters; accents are dropped and `&` becomes `and`.

- Edit the address and it stops following the title. Saved articles keep their address when you change the title.
- If you leave the address empty and the title's address is taken, RelayDesk adds `-2`, `-3` and so on. An address you type that another article already uses is refused: *Another article already uses this address.*
- Changing a published article's address breaks links to the old one: there are no redirects. Change it before you share the link.

## Drafts and publishing {#publishing}

| Button | What it does |
| --- | --- |
| **Save draft** | Saves the article without publishing it. Drafts can only be seen in the editor. |
| **Publish** | Puts the article on the help center. It needs some text: *Write the article before publishing it.* |
| **Publish changes** | On a published article, saves your edits to the live article. Available when you have unsaved changes. |
| **Unpublish** | Takes a published article off the help center and makes it a draft again: *Unpublished. Only your team can see it now.* |
| **View** | Opens the published article on the help center. |

The help center shows each article's last update date, in UTC. **Delete article** removes it for good, and links to it stop working; if an article is only out of date, unpublish it instead.

## Order

Categories appear in the order you set with **Move up** and **Move down** in their menus. Inside a category, articles are listed alphabetically by title; there's no way to reorder them by hand, so a title's first words decide where it sits.

On the help center's home page, each category card lists its first four articles, and **Popular articles** shows the six most viewed. Under an article, **Related articles** lists up to five others from the same category, most viewed first.

## Views and helpful votes {#feedback}

Under every article, readers are asked *Was this article helpful?* with **Yes** and **No**. Someone who says no is offered the chat: *Want to ask someone instead?*

| Count | How it's counted |
| --- | --- |
| **Views** | Once per article for each network address every 30 minutes, when the page is shown. Your team's visits to the help center count; opening the article in the editor doesn't. |
| **Helpful** | The share of votes that were **Yes**, from one vote per article for each network address every 24 hours. |

Only published articles collect views and votes. Because they're counted by network address, everyone in an office that shares one internet connection counts as one reader at a time.

The article list in **Help center** has **Views** and **Helpful** columns, and the editor's sidebar says, for example, *87% found it helpful (46 votes)*. An article with lots of views and few helpful votes is the one to rewrite first.

## Related

:::cards
- icon:book-2 [Help center](/docs/help-center): The public site, its address, branding and search.
- icon:message-reply [Replies](/docs/inbox/replies): Link an article in a reply with **Link a help article**.
- icon:bookmarks [Saved replies](/docs/inbox/saved-replies): Answers your team sends in conversations, rather than publishes.
:::
