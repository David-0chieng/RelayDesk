---
title: Export yesterday's conversations every night
sidebarTitle: Nightly export
description: A scheduled job that writes the previous day's conversations and messages to CSV files for your data warehouse, paging through the API correctly and staying inside the rate limit.
keywords: export, csv, data warehouse, bigquery, snowflake, analytics, backup, cron, scheduled job, pagination, rate limit, timezone
---

Mlima Coffee's analyst wants support data next to orders in the data warehouse: what customers wrote about, how fast the team answered, which deliveries went wrong. This recipe is a job that runs once a night and writes two CSV files for the day before:

- `conversations-2026-11-20.csv`: one row for each conversation that had a message that day, with its status, priority, channel, inbox, customer, assignee, team and labels.
- `messages-2026-11-20.csv`: one row for each message, reply and internal note from that day, with who sent it and what they wrote.

"The day before" is measured in your workspace's timezone, so Mlima's export runs from midnight to midnight in Nairobi. Pass a date to export a different day, or to run one again.

## How it finds the day's messages

The API has no "changed since" filter, so the job works from the order [List conversations](/docs/api/conversations/list) can give it: `sort=newest`, by the time of each conversation's latest message.

1. It pages through conversations, 100 at a time, until it reaches one whose `lastMessageAt` is before the start of the day. Every conversation with a message that day comes before that point.
2. It reads the start of the list again, for conversations that got a new message while it was paging. Those move to the top of the list, possibly past the page the job was on. See [Lists change while you page through them](/docs/api/pagination#consistency).
3. For each of those conversations, it reads messages back from the newest with [List messages](/docs/api/messages/list), 200 at a time, until it's past the start of the day, and keeps the ones from that day.

Activity lines, like "Wanjiru Kamau assigned this to Baraka Otieno", are left out. Internal notes are kept, but a note on its own doesn't change `lastMessageAt`, so a conversation where the only thing that happened all day was a note isn't exported.

## What you need

- An API key that can read conversations: **Read only** is enough.
- Node.js 18 or later, or Python 3.9 or later with Requests (`pip install requests`). On Windows, Python also needs `pip install tzdata` for timezones.
- Somewhere to run it on a schedule: cron on a server, or your platform's scheduled jobs.

## The job

It doesn't use the API helper from the other recipes. A job that makes hundreds of requests in a row should pace itself, so its `get` reads the [rate limit headers](/docs/api/rate-limits#headers) on every response, and when `X-RateLimit-Remaining` reaches 0, waits until `X-RateLimit-Reset` instead of running into a `429`. It still waits out a `429` or a `5xx` if one comes, as `Retry-After` says.

```js title="JavaScript"
// export-conversations.mjs
import fs from "node:fs"
import path from "node:path"

const API_URL = "{{API_URL}}"
const OUT_DIR = process.env.EXPORT_DIR ?? "."

// node export-conversations.mjs [YYYY-MM-DD]. Without a date, it exports yesterday.
const { workspace, inboxes, teammates, teams, labels } = await get("")
const timeZone = workspace.timezone
const date = process.argv[2] ?? dayBefore(today(timeZone))
const start = startOf(date, timeZone)
const end = startOf(dayAfter(date), timeZone)

// Every conversation with a message since `start`, then any that moved to the top while that ran
// (with five minutes to spare, in case this computer's clock and RelayDesk's differ).
const runStarted = new Date(Date.now() - 5 * 60_000)
const found = await conversationsSince(start, new Map())
await conversationsSince(runStarted, found)

const name = (list) => new Map(list.map((item) => [item.id, item.name]))
const [inboxName, teammateName, teamName, labelName] = [name(inboxes), name(teammates), name(teams), name(labels)]
const conversations = [["number", "id", "status", "priority", "channel", "inbox", "subject", "customer", "customer_email", "assignee", "team", "labels", "created_at", "last_message_at", "messages"]]
const messages = [["conversation", "id", "created_at", "type", "sender_type", "sender", "status", "body", "attachments"]]

for (const conversation of found.values()) {
  const that = await messagesBetween(conversation, start, end)
  if (!that.length) continue
  conversations.push([
    conversation.number,
    conversation.id,
    conversation.status,
    conversation.priority,
    conversation.channel,
    inboxName.get(conversation.inboxId),
    conversation.subject,
    conversation.contact.name,
    conversation.contact.email,
    teammateName.get(conversation.assigneeId),
    teamName.get(conversation.teamId),
    conversation.labelIds.map((id) => labelName.get(id)).join("; "),
    conversation.createdAt,
    conversation.lastMessageAt,
    that.length,
  ])
  for (const message of that) {
    const files = message.attachments.map((file) => file.fileName).join("; ")
    messages.push([conversation.number, message.id, message.createdAt, message.type, message.senderType, message.sender?.name, message.status, message.body, files])
  }
}

fs.writeFileSync(path.join(OUT_DIR, `conversations-${date}.csv`), csv(conversations))
fs.writeFileSync(path.join(OUT_DIR, `messages-${date}.csv`), csv(messages))
console.log(`${date} (${timeZone}): ${conversations.length - 1} conversations, ${messages.length - 1} messages`)

/** Conversations whose latest message is at or after `since`, newest first, added to `found`. */
async function conversationsSince(since, found) {
  for (let page = 1; ; page++) {
    const { items } = await get(`/conversations?status=all&sort=newest&pageSize=100&page=${page}`)
    for (const conversation of items) {
      if (new Date(conversation.lastMessageAt) < since) return found
      if (!found.has(conversation.id)) found.set(conversation.id, conversation)
    }
    if (items.length < 100) return found
  }
}

/** A conversation's messages, replies and notes from `start` up to `end`, oldest first. */
async function messagesBetween(conversation, start, end) {
  let all = []
  let before = null
  do {
    const query = new URLSearchParams({ limit: "200", ...(before ? { before } : {}) })
    const page = await get(`/conversations/${conversation.id}/messages?${query}`, { missingOk: true })
    if (!page) return [] // Deleted while the export ran.
    all = [...page.items, ...all]
    before = page.hasMore && new Date(page.items[0].createdAt) >= start ? page.items[0].id : null
  } while (before)
  return all.filter((message) => message.type !== "activity" && new Date(message.createdAt) >= start && new Date(message.createdAt) < end)
}

/** GETs from the API, pacing itself to the rate limit and retrying temporary failures. */
async function get(pathAndQuery, { missingOk = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    let response = null
    try {
      response = await fetch(API_URL + pathAndQuery, {
        headers: { Authorization: `Bearer ${process.env.RELAYDESK_API_KEY}` },
        signal: AbortSignal.timeout(30_000),
      })
    } catch (error) {
      if (attempt === 5) throw error
    }
    if (!response || ((response.status === 429 || response.status >= 500) && attempt < 5)) {
      await pause(Number(response?.headers.get("Retry-After")) || 2 ** attempt)
      continue
    }
    if (response.status === 404 && missingOk) return null
    const data = await response.json()
    if (!response.ok) throw new Error(`${data.code}: ${data.error} (request ${data.requestId})`)
    // That was the last request this minute allows: wait for the next minute rather than get a 429.
    if (response.headers.get("X-RateLimit-Remaining") === "0") await pause(Number(response.headers.get("X-RateLimit-Reset")) - Date.now() / 1000)
    return data
  }
}

async function pause(seconds) {
  const wait = Math.max(1, Math.ceil(seconds))
  console.log(`Waiting ${wait}s for the rate limit`)
  await new Promise((resolve) => setTimeout(resolve, wait * 1000))
}

/** Rows as CSV: quoted where needed, with CRLF line ends. */
function csv(rows) {
  const cell = (value) => {
    const text = value == null ? "" : String(value)
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
}

/** Today's date in a timezone, as YYYY-MM-DD. */
function today(timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date())
  const part = (type) => parts.find((item) => item.type === type).value
  return `${part("year")}-${part("month")}-${part("day")}`
}

function dayBefore(date) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
}

function dayAfter(date) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
}

/** The moment a date (YYYY-MM-DD) starts in a timezone. */
function startOf(date, timeZone) {
  const midnight = Date.parse(`${date}T00:00:00Z`)
  const offset = (at) => {
    const zone = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(at).find((item) => item.type === "timeZoneName").value
    const [, sign, hours, minutes] = /([+-])(\d\d):(\d\d)/.exec(zone) ?? ["", "+", "0", "0"]
    return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000
  }
  // Worked out twice, in case the offset changes that night (daylight saving).
  return new Date(midnight - offset(new Date(midnight - offset(new Date(midnight)))))
}
```

```python title="Python"
# export_conversations.py
import csv
import math
import os
import sys
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import requests

API_URL = "{{API_URL}}"
OUT_DIR = os.environ.get("EXPORT_DIR", ".")


def get(path, params=None, missing_ok=False):
    """GETs from the API, pacing itself to the rate limit and retrying temporary failures."""
    for attempt in range(1, 6):
        try:
            response = requests.get(API_URL + path, params=params, headers={"Authorization": f"Bearer {os.environ['RELAYDESK_API_KEY']}"}, timeout=30)
        except requests.RequestException:
            if attempt == 5:
                raise
            pause(2**attempt)
            continue
        if (response.status_code == 429 or response.status_code >= 500) and attempt < 5:
            pause(int(response.headers.get("Retry-After") or 2**attempt))
            continue
        if response.status_code == 404 and missing_ok:
            return None
        data = response.json()
        if not response.ok:
            raise RuntimeError(f"{data['code']}: {data['error']} (request {data['requestId']})")
        # That was the last request this minute allows: wait for the next minute rather than get a 429.
        if response.headers.get("X-RateLimit-Remaining") == "0":
            pause(int(response.headers["X-RateLimit-Reset"]) - time.time())
        return data


def pause(seconds):
    wait = max(1, math.ceil(seconds))
    print(f"Waiting {wait}s for the rate limit", flush=True)
    time.sleep(wait)


def parse(timestamp):
    return datetime.fromisoformat(timestamp.replace("Z", "+00:00"))


def conversations_since(since, found):
    """Conversations whose latest message is at or after `since`, newest first, added to `found`."""
    page = 1
    while True:
        items = get("/conversations", {"status": "all", "sort": "newest", "pageSize": 100, "page": page})["items"]
        for conversation in items:
            if parse(conversation["lastMessageAt"]) < since:
                return found
            found.setdefault(conversation["id"], conversation)
        if len(items) < 100:
            return found
        page += 1


def messages_between(conversation, start, end):
    """A conversation's messages, replies and notes from `start` up to `end`, oldest first."""
    everything, before = [], None
    while True:
        page = get(f"/conversations/{conversation['id']}/messages", {"limit": 200, **({"before": before} if before else {})}, missing_ok=True)
        if page is None:
            return []  # Deleted while the export ran.
        everything = page["items"] + everything
        if not (page["hasMore"] and parse(page["items"][0]["createdAt"]) >= start):
            break
        before = page["items"][0]["id"]
    return [message for message in everything if message["type"] != "activity" and start <= parse(message["createdAt"]) < end]


def main():
    # python export_conversations.py [YYYY-MM-DD]. Without a date, it exports yesterday.
    workspace = get("")
    zone = ZoneInfo(workspace["workspace"]["timezone"])
    day = datetime.strptime(sys.argv[1], "%Y-%m-%d").date() if len(sys.argv) > 1 else datetime.now(zone).date() - timedelta(days=1)
    start = datetime.combine(day, datetime.min.time(), tzinfo=zone)
    end = datetime.combine(day + timedelta(days=1), datetime.min.time(), tzinfo=zone)

    # Every conversation with a message since `start`, then any that moved to the top while that ran
    # (with five minutes to spare, in case this computer's clock and RelayDesk's differ).
    run_started = datetime.now(zone) - timedelta(minutes=5)
    found = conversations_since(start, {})
    conversations_since(run_started, found)

    names = {key: {item["id"]: item["name"] for item in workspace[key]} for key in ("inboxes", "teammates", "teams", "labels")}
    conversation_rows = [["number", "id", "status", "priority", "channel", "inbox", "subject", "customer", "customer_email", "assignee", "team", "labels", "created_at", "last_message_at", "messages"]]
    message_rows = [["conversation", "id", "created_at", "type", "sender_type", "sender", "status", "body", "attachments"]]
    for conversation in found.values():
        that_day = messages_between(conversation, start, end)
        if not that_day:
            continue
        conversation_rows.append([
            conversation["number"],
            conversation["id"],
            conversation["status"],
            conversation["priority"],
            conversation["channel"],
            names["inboxes"].get(conversation["inboxId"]),
            conversation["subject"],
            conversation["contact"]["name"],
            conversation["contact"]["email"],
            names["teammates"].get(conversation["assigneeId"]),
            names["teams"].get(conversation["teamId"]),
            "; ".join(names["labels"].get(label, "") for label in conversation["labelIds"]),
            conversation["createdAt"],
            conversation["lastMessageAt"],
            len(that_day),
        ])
        for message in that_day:
            files = "; ".join(file["fileName"] for file in message["attachments"])
            sender = (message["sender"] or {}).get("name")
            message_rows.append([conversation["number"], message["id"], message["createdAt"], message["type"], message["senderType"], sender, message["status"], message["body"], files])

    for name, rows in ((f"conversations-{day}.csv", conversation_rows), (f"messages-{day}.csv", message_rows)):
        with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as file:
            csv.writer(file).writerows(rows)
    print(f"{day} ({zone.key}): {len(conversation_rows) - 1} conversations, {len(message_rows) - 1} messages")


if __name__ == "__main__":
    main()
```

## Run it

```bash
export RELAYDESK_API_KEY="rdk_..."

node export-conversations.mjs              # yesterday
node export-conversations.mjs 2026-11-20   # a given day
# or: python export_conversations.py [2026-11-20]
```

It prints what it wrote:

EXPORT_OUTPUT_PLACEHOLDER

## Schedule it

Run it once a day, some time after midnight in your workspace's timezone, so the day is over. On a Linux server with cron, this runs it at 00:30 server time and keeps a log:

```text
30 0 * * * cd /srv/relaydesk-export && EXPORT_DIR=/srv/relaydesk-export/files node export-conversations.mjs >> export.log 2>&1
```

Cron doesn't read your shell's environment, so set `RELAYDESK_API_KEY` in the crontab or in a file the job loads, and keep that file readable only by the job's user.

## Running it in production

- **Rate limits.** The job makes one request for each 100 conversations in the list, plus at least one for each conversation that had a message that day. A day with 600 conversations is about 610 requests: the job uses the minute's 300, waits for the next minute, and carries on, finishing in a little over two minutes. Give it its own key, so the pauses don't slow down your other integrations, and so they don't slow it down.
- **Re-running a day.** Running it again for the same date writes the same files, plus anything that has arrived late, like a delivery receipt changing a message's `status`. In your warehouse, replace that day's rows rather than adding to them: each message's `id` is unique.
- **What "that day" means.** Days run from midnight to midnight in the workspace's timezone, from [Get the workspace](/docs/api/workspace/get). If someone changes the timezone, later exports follow the new one, so around the change two days can overlap or leave a gap of a few hours.
- **Failures.** The job retries timeouts, `429` and `5xx` responses a few times, then stops with an error and a non-zero exit code, without writing partial files. Have your scheduler alert you on a non-zero exit, and run the day again once it's fixed.
- **Changes after the day ends.** A conversation exported as open might be resolved the next morning. If you need the current state of every conversation, not what happened each day, export the whole list on a schedule instead, or use [webhooks](/docs/webhooks) to keep a copy up to date as things change.
- **Spreadsheets.** If people open the files in Excel or Google Sheets, a message that starts with `=`, `+`, `-` or `@` can be read as a formula. Load them into your warehouse as text, or put a `'` in front of such cells before they're opened.
- **Privacy.** The files hold customers' names, email addresses and everything they wrote. Store them like the rest of your customer data, and delete old ones on the schedule your privacy policy promises. When you delete a customer in RelayDesk, delete their rows from the warehouse too.

## Related

:::cards
- icon:list-numbers [Pagination](/docs/api/pagination): Pages, message batches, and why lists shift while you read them.
- icon:gauge [Rate limits](/docs/api/rate-limits): How the per-minute limit works, and the headers on every response.
- icon:report-analytics [Reports](/docs/insights/reports): Charts and CSV exports in RelayDesk itself, without code.
- icon:history [Request IDs](/docs/api/request-ids): Find any request the job made in your request log.
:::
