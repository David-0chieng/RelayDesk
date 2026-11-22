---
title: Help center
description: A public site of answers your customers can search before they write in, at your RelayDesk address, with your website chat built in.
keywords: knowledge base, kb, faq, self-service, support site, articles, categories, public help
---

The help center is a small public website of articles: how delivery works, how to pause a subscription, which grind suits a V60. Customers search it or browse by topic, and anyone still stuck can open your website chat from any page. In the [demo workspace](/docs/self-hosting/demo), Mlima Coffee's is at `/help/demo`.

Admins run it from **Help center** in the sidebar: writing articles, grouping them into categories, and choosing how the site looks. Agents can't open that page, but they can link published articles in replies.

## Set it up

:::steps
### Write a few articles

Choose **New article** and answer the questions you're asked most. Publish each one when it's ready. See [Articles](/docs/help-center/articles).

### Group them into categories

Under **Categories**, choose **+** to add one, like *Orders & delivery* or *Subscriptions*. Then pick the category in each article's sidebar.

### Make it yours

Choose **Help center settings** and set the **Title**, the **Welcome line** and the **Accent colour**. See [Branding](#branding).

### Turn it on

Turn on **Help center is on** in the settings and choose **Save**, or choose **Turn it on** in the banner that says *Your help center is off.* It's live straight away.
:::

## Your help center's address {#address}

The help center lives at `{{BASE_URL}}/help/` followed by your workspace's short name, which was made from the workspace name when it was created: Mlima Coffee's would be `{{BASE_URL}}/help/mlima-coffee`. **Help center settings** shows the full **Address** with a copy button, and **View help center** opens it.

The short name doesn't change when you rename the workspace, and you can't edit it, so the address stays the same. The help center is always on the same address as the rest of RelayDesk, with no separate domain setting of its own, so link to it from your website's menu or footer.

While the help center is off, only signed-in members of your workspace can open it, with a banner that says *Preview: your help center is turned off, so only your team can see it.* Everyone else gets a page-not-found.

## Branding {#branding}

| Setting | Where it shows |
| --- | --- |
| **Title** | In the header beside your workspace's name, at the start of the breadcrumbs, and in the home page's browser tab: *Mlima Coffee help center · Mlima Coffee*. Up to 80 characters. |
| **Welcome line** | Under *How can we help?* on the home page, and in link previews. Up to 300 characters. |
| **Accent colour** | The header's badge, buttons, links, the search box's focus ring and the home page's banner. Pick it or type a hex color like `#a0522d`. |

The badge in the header shows the first letter of your workspace's name, and every page ends with your name and *Powered by RelayDesk*. Text on the accent color switches between dark and white so it stays readable. The help center always uses a light theme. The accent color is also used by the [satisfaction survey page](/docs/insights/satisfaction#what-customers-see).

## What customers see

![The home page of Mlima Coffee's help center, with the website chat button in the corner](/docs/help-center.webp)

**The home page** has *How can we help?*, your welcome line and a search box, then:

- **Browse by topic**: a card for each category that has published articles, in your order, with up to four of its articles and **All 12 articles** when there are more.
- **Popular articles**: the six most viewed, from any category.
- **Can't find what you're looking for?**, with **Chat with us**.

Until something is published, it says *Nothing here yet* and offers the chat.

**A category page** lists all its published articles with their summaries. A category with nothing published isn't shown anywhere.

**An article page** has the article, the date it was last updated, *Was this article helpful?*, up to five related articles from the same category, and *Still stuck? Send us a message*. Long articles get an **On this page** list. See [Articles](/docs/help-center/articles).

Articles without a category don't appear under **Browse by topic**, but they're in search results, in **Popular articles** when they're among the most viewed, and at their own address.

## Search {#search}

The search box is on every page. It matches whole words in titles and article text, in English, so *deliveries* also finds *delivery*, and any part of a title, so *subscr* finds *Pause, skip or change your subscription*. Titles that match rank first, then the closest matches, then the most viewed. It shows up to 20 results, each with the passage where the words appear, highlighted.

With no results, customers see *Try fewer or different words, or check the spelling*, and a **Chat with us** button. Search result pages ask search engines not to index them; the rest of the help center can be indexed.

## Website chat in the help center {#chat}

If you have a website chat inbox that's turned on, the help center loads it: the chat button sits in the corner of every page, the header has **Contact us**, and **Chat with us** appears where customers might need it, including after they say an article didn't help. With more than one website chat inbox, it uses the oldest one.

Conversations started there land in that inbox like any other chat. The inbox's **Allowed websites** list doesn't block it, because your RelayDesk address is always allowed. With no website chat turned on, the chat buttons don't appear.

## Linking articles in replies

In a conversation, the book icon in the composer, **Link a help article**, searches your published articles and adds the title and link to your reply. Agents see published articles only. See [Replies](/docs/inbox/replies).

## Categories {#categories}

Add a category with **+** next to **Categories**: a **Name** (up to 60 characters) and an optional **Description**, shown under the name on the help center. Each category's menu has:

- **Rename**, which changes the name and description. The category's address, made from its first name, stays the same.
- **Move up** and **Move down**, which set the order on the home page.
- **Delete**. Its articles stay, without a category.

The list in **Help center** also shows **All articles**, **Published**, **Drafts** and **No category**, with counts, and **Find an article** searches titles.

## Related

:::cards
- icon:article [Articles](/docs/help-center/articles): Write, format, publish and measure articles.
- icon:message-circle [Website chat](/docs/channels/website-chat): The chat your help center uses.
- icon:app-window [Demo workspace](/docs/self-hosting/demo): Mlima Coffee's help center, with nine published articles and a draft.
:::
