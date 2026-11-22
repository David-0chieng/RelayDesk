# Writing the RelayDesk docs

Every page under `/docs` is a Markdown file in `content/docs/`, except the API endpoint and webhook event
pages, which are generated from `lib/docs/api/spec.ts`. The sidebar order lives in `lib/docs/nav.ts`: a
new page needs an entry there, and a page in the navigation without a file fails the build.

| File | Address |
| --- | --- |
| `content/docs/index.md` | `/docs` |
| `content/docs/quickstart.md` | `/docs/quickstart` |
| `content/docs/channels/index.md` | `/docs/channels` |
| `content/docs/channels/email.md` | `/docs/channels/email` |

Files and folders starting with `_` or `.` are ignored, so `_draft.md` is a safe place for unfinished work.

Every page also exists as plain Markdown at its address plus `.md` (`/docs/quickstart.md`), in
`/llms.txt` and in `/llms-full.txt`. Those are generated from the same file, so write for both: no meaning
that only makes sense visually.

## Frontmatter

```yaml
---
title: Quickstart
description: Put chat on your website, make an API call and receive a webhook, in about ten minutes.
sidebarTitle: Quickstart        # optional, when the sidebar needs something shorter than the title
keywords: setup, first steps    # optional, extra words for search
---
```

`title` is the page's H1, so don't repeat it as `# Heading` in the body. `description` sits under the title,
in search results, in link previews and in llms.txt. One or two plain sentences, ending with a full stop.

## This deployment's addresses

Examples should work when pasted, so use these instead of a made-up domain:

| Write | Becomes |
| --- | --- |
| `{{BASE_URL}}` | where RelayDesk runs, e.g. `https://relaydesk.example.com` |
| `{{API_URL}}` | `{{BASE_URL}}/api/v1` |
| `{{WIDGET_URL}}` | `{{BASE_URL}}/widget.js` |

They work anywhere, code blocks included.

## Markdown

GitHub-flavoured Markdown (tables, task lists, `~~strikethrough~~`, autolinks), plus the following.

### Callouts

```markdown
> [!NOTE]
> Useful background.
```

`NOTE`, `TIP`, `WARNING` (something might go wrong), `CAUTION` (something can't be undone, or is a security
risk) and `IMPORTANT`. Use them sparingly: one or two on a page at most.

### Code

````markdown
```bash title="cURL"
curl {{API_URL}}/workspace -H "Authorization: Bearer $RELAYDESK_API_KEY"
```
````

- `title="…"` gives the block a header. Consecutive titled blocks become tabs, and the reader's choice is
  remembered across the site, so use the same titles everywhere: `cURL`, `Python`, `JavaScript`, `PHP`, `Go`,
  `Java`, `Ruby` for languages; `Express`, `Flask`, `Next.js` and so on for frameworks.
- `lines` adds line numbers; `{2,4-6}` highlights lines.
- Languages: `bash`, `json`, `js`, `ts`, `tsx`, `jsx`, `python`, `php`, `ruby`, `go`, `java`, `html`, `vue`,
  `liquid`, `http`, `yaml`, `diff`, `text`.
- API keys in examples always come from `RELAYDESK_API_KEY`, webhook secrets from `RELAYDESK_WEBHOOK_SECRET`.

### Containers

A line of three colons and a name opens one; three colons close it. To put one inside another, give the
outer one more colons (`::::steps` around `:::tabs`).

```markdown
:::steps
### Create an API key
In **Settings → API & webhooks**, choose **New key**.

### Store it
…
:::
```

| Container | What it does |
| --- | --- |
| `:::steps` | Numbered steps; each `###` heading starts one (and shows in "On this page"). |
| `:::tabs` | Tabs; each `###` heading is a tab's label. The choice is shared with other tabs that have the same labels. |
| `:::accordion Question?` | A collapsible question. Several in a row make a FAQ list, and each one is searchable. |
| `:::cards` / `:::cards cols=3` | A grid of links. Each list item: `- icon:rocket [Title](/docs/x): One sentence.` Icons are in `components/docs/icons.tsx`. |

### Blocks from the API description

These come from `lib/docs/api/spec.ts`, so they never drift from the reference:

| Block | Shows |
| --- | --- |
| `:::object Conversation` | Every field of a schema, then an example. |
| `:::endpoints conversations` | A resource's endpoints, linked. |
| `:::events` | Every webhook event and when it's sent. |
| `:::envelope` / `:::envelope headers` | A webhook delivery's body fields, or its headers. |
| `:::error-codes` | Every API error code. |
| `:::request conversations.create` | That endpoint's example request in every language. |
| `:::response conversations.get 200` | One of its example responses. |

They're single lines followed by a closing `:::`:

```markdown
:::object Conversation
:::
```

### Everything else

- Keys: `[[Ctrl]]+[[K]]`, `[[Esc]]`.
- A heading's link id comes from its text; pin one with `## Retries {#retry-schedule}`.
- Links to other pages are relative: `[Rate limits](/docs/api/rate-limits)`. Endpoint pages are at
  `/docs/api/<resource>/<list|create|get|update|delete>`, events at `/docs/webhooks/events/<event-name>`.
- In tables, write `\|` for a `|` inside inline code.
- Raw HTML is ignored. If something needs a new component, add a container instead.
- Images go in `public/docs/` and are linked as `![What it shows](/docs/inbox.png)`.

## How the docs sound

- Talk to the reader: "you", "your team". Short sentences. Start with what they're trying to do.
- Name things exactly as the app does, in bold: **Settings → Inboxes**, **Assign to me**. Check the label in
  the code or the app before writing it.
- Every fact comes from the code: limits, defaults, error messages, field names, what happens when. If you
  can't confirm something, leave it out.
- Prefer a real example to a description of one. Use the demo company's world (a coffee roaster in Nairobi
  called Mlima Coffee, orders, deliveries, wholesale customers) when an example needs names.
- No filler: no "simply", "just", "easily", "seamless", "powerful", "robust", "leverage", "In today's…",
  and no closing summary that repeats the page. No emoji.
- American spelling (color, customize), and sentence case for headings.
