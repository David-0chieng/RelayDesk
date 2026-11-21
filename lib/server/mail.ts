import "server-only"

import { createTransport, type Transporter } from "nodemailer"

import { appUrl } from "./env"

/**
 * System email (invites, password resets, agent notifications) goes through the server's own
 * SMTP account in SMTP_URL, e.g. smtps://user:password@smtp.example.com:465. Customer replies
 * use each email inbox's own settings instead (lib/server/channels/email).
 */
export const systemMailConfigured = () => Boolean(process.env.SMTP_URL)

let transport: Transporter | null = null

export async function sendSystemEmail(message: { to: string; subject: string; text: string; html?: string; fromName?: string }) {
  if (!process.env.SMTP_URL) return false
  transport ??= createTransport(process.env.SMTP_URL)
  const host = new URL(appUrl()).hostname
  const from = process.env.MAIL_FROM ?? `RelayDesk <no-reply@${host}>`
  const address = from.match(/<([^>]+)>/)?.[1] ?? from
  await transport.sendMail({
    from: message.fromName ? { name: message.fromName, address } : from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    headers: { "Auto-Submitted": "auto-generated" },
  })
  return true
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

/** A plain, readable email with one button, optionally quoting chat messages. */
export function simpleEmailHtml({
  heading,
  paragraphs,
  quotes = [],
  action,
  footer,
}: {
  heading: string
  paragraphs: string[]
  quotes?: { author: string; text: string }[]
  action?: { label: string; url: string }
  footer?: string
}) {
  const quoteHtml = quotes
    .map(
      (quote) => `<div style="margin:0 0 14px;padding:2px 0 2px 14px;border-left:3px solid #e6e8ee">
<p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#6b7385">${escape(quote.author)}</p>
<p style="margin:0;font-size:15px;line-height:1.55;white-space:pre-wrap">${escape(quote.text)}</p></div>`
    )
    .join("")
  return `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c2333">
<div style="max-width:520px;margin:32px auto;background:#fff;border:1px solid #e6e8ee;border-radius:12px;padding:32px">
<h1 style="margin:0 0 16px;font-size:20px">${escape(heading)}</h1>
${paragraphs.map((paragraph) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55">${escape(paragraph)}</p>`).join("")}
${quoteHtml}
${action ? `<p style="margin:24px 0 8px"><a href="${escape(action.url)}" style="display:inline-block;background:#f2a428;color:#1a1202;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:8px">${escape(action.label)}</a></p><p style="margin:0;font-size:12px;color:#6b7385;word-break:break-all">${escape(action.url)}</p>` : ""}
</div>
${footer ? `<p style="max-width:520px;margin:0 auto 32px;padding:0 8px;font-size:12px;line-height:1.5;color:#8a91a3;text-align:center">${escape(footer)}</p>` : ""}
</body></html>`
}
