import "server-only"

import { sql } from "drizzle-orm"

import { signValue } from "../crypto"
import { db } from "../db"
import { appUrl } from "../env"
import { sendSystemEmail, simpleEmailHtml, systemMailConfigured } from "../mail"
import { isVerifiedSource, newVerifiedLinkToken } from "./widget"

/** How long an agent's reply can sit unseen in the chat before we email it. */
const UNSEEN_MINUTES = 3

/** Written by a teammate or sent through the API; not automatic messages like greetings or surveys. */
const teamReply = sql.raw(`(m.sender_type = 'user' or m.attributes ? 'apiKey')`)

/**
 * Website visitors often close the tab before anyone answers. If they left an email address,
 * replies they haven't seen after a few minutes are emailed to them with a link back to the chat.
 */
export async function emailUnseenReplies(workspaceId: string) {
  if (!systemMailConfigured()) return
  const since = sql`greatest(coalesce(c.contact_last_seen_at, 'epoch'::timestamptz), coalesce((c.meta->>'continuityEmailedAt')::timestamptz, 'epoch'::timestamptz))`
  const due = await db.execute<{
    id: string
    inbox_id: string
    public_token: string
    inbox_config: Record<string, unknown>
    inbox_secrets: string
    email: string
    name: string
    source_id: string
    workspace_name: string
  }>(sql`
    select c.id, c.inbox_id, i.public_token, i.config as inbox_config, i.secrets as inbox_secrets, ct.email, ct.name, ci.source_id, w.name as workspace_name
    from conversations c
    join inboxes i on i.id = c.inbox_id and i.channel = 'widget' and i.enabled
    join contacts ct on ct.id = c.contact_id and ct.email is not null and not ct.blocked
    join contact_identities ci on ci.id = c.contact_identity_id
    join workspaces w on w.id = c.workspace_id
    where c.workspace_id = ${workspaceId}
      and c.last_message_at > now() - interval '2 days'
      and exists (
        select 1 from messages m
        where m.conversation_id = c.id and m.type = 'outgoing' and ${teamReply}
          and m.created_at < now() - make_interval(mins => ${UNSEEN_MINUTES})
          and m.created_at > ${since}
      )
    limit 25
  `)

  for (const row of due.rows) {
    // Every reply they haven't seen, not only the ones past the wait, so a burst becomes one email.
    // The newest timestamp is kept as text: JS dates would drop the microseconds and resend it.
    const replies = await db.execute<{ body: string; author: string | null; at: string }>(sql`
      select m.body, u.name as author, m.created_at::text as at
      from messages m
      join conversations c on c.id = m.conversation_id
      left join users u on u.id = m.sender_id
      where m.conversation_id = ${row.id} and m.type = 'outgoing' and ${teamReply} and m.created_at > ${since}
      order by m.created_at
      limit 20
    `)
    if (!replies.rows.length) continue
    const newest = replies.rows.at(-1)!.at
    const claimed = await db.execute(sql`
      update conversations c set meta = jsonb_set(c.meta, '{continuityEmailedAt}', to_jsonb(${newest}::text))
      where c.id = ${row.id} and coalesce((c.meta->>'continuityEmailedAt')::timestamptz, 'epoch'::timestamptz) < ${newest}::timestamptz
      returning c.id
    `)
    if (!claimed.rows.length) continue

    const firstName = row.name.trim().split(/\s+/)[0] ?? ""
    const authors = [...new Set(replies.rows.map((reply) => reply.author?.split(" ")[0] || "The team"))]
    const who = authors.length === 1 ? authors[0] : "The team"
    // Signed-in (verified) customers get a link of their own kind; it can't be made once verification is off.
    const visitorToken = isVerifiedSource(row.source_id)
      ? newVerifiedLinkToken({ id: row.inbox_id, config: row.inbox_config, secrets: row.inbox_secrets }, row.source_id.slice("user:".length))
      : signValue("visitor", `${row.inbox_id}:${row.source_id}`)
    const link = visitorToken ? `${appUrl()}/widget/${row.public_token}?v=${encodeURIComponent(visitorToken)}` : null
    const quotes = replies.rows.filter((reply) => reply.body.trim()).map((reply) => ({ author: reply.author?.split(" ")[0] || row.workspace_name, text: reply.body.trim() }))
    const heading = `${who} from ${row.workspace_name} replied`
    const footer = `You're getting this because you chatted with ${row.workspace_name} on their website and left this address.`
    try {
      await sendSystemEmail({
        to: row.email,
        fromName: row.workspace_name,
        subject: heading,
        text: [
          firstName ? `Hi ${firstName},` : "Hi,",
          "",
          `You have ${quotes.length === 1 ? "a new reply" : "new replies"} in your chat with ${row.workspace_name}:`,
          "",
          ...quotes.flatMap((quote) => [`${quote.author}:`, quote.text, ""]),
          link ? `Continue the conversation: ${link}` : `Reply in the chat on ${row.workspace_name}'s website.`,
          "",
          footer,
        ].join("\n"),
        html: simpleEmailHtml({
          heading,
          paragraphs: [firstName ? `Hi ${firstName},` : "Hi,", `You have ${quotes.length === 1 ? "a new reply" : "new replies"} in your chat with ${row.workspace_name}:`],
          quotes,
          action: link ? { label: "Continue the conversation", url: link } : undefined,
          footer: link ? footer : `Reply in the chat on ${row.workspace_name}'s website. ${footer}`,
        }),
      })
    } catch (error) {
      console.error(`[continuity] email for conversation ${row.id} failed:`, error instanceof Error ? error.message : error)
    }
  }
}
