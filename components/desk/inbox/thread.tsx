"use client"

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  IconAlertTriangleFilled,
  IconBrandInstagram,
  IconBrandMessenger,
  IconCheck,
  IconChecks,
  IconClock,
  IconDownload,
  IconFile,
  IconLoader2,
  IconLock,
  IconMail,
  IconMapPin,
  IconRefresh,
  IconRobot,
  IconTemplate,
} from "@tabler/icons-react"

import type { AttachmentDTO, ContactDTO, MessageDTO } from "@/lib/shared/dto"
import type { Channel } from "@/lib/shared/types"
import { dayKey, formatBytes, formatDay, formatTime } from "@/lib/client/format"
import { usePresence } from "@/lib/client/presence"
import { AgentAvatar, ContactAvatar } from "@/components/desk/parts"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const MENTION = /@\[([^\]]+)\]\(mention:[0-9a-f-]{36}\)/g
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,:;!?)\]]/g

/** Message text with links and @mentions, escaped by React. */
function MessageText({ text, className }: { text: string; className?: string }) {
  const parts: React.ReactNode[] = []
  const pattern = new RegExp(`${MENTION.source}|${URL_PATTERN.source}`, "g")
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > last) parts.push(text.slice(last, start))
    if (match[1]) {
      parts.push(
        <span key={start} className="rounded bg-brand-300/40 px-0.5 font-semibold text-brand-900 dark:bg-brand-400/20 dark:text-brand-200">
          @{match[1]}
        </span>
      )
    } else {
      parts.push(
        <a key={start} href={match[0]} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2">
          {match[0]}
        </a>
      )
    }
    last = start + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <p className={cn("whitespace-pre-wrap break-words", className)}>{parts}</p>
}

export function Thread({
  messages,
  contact,
  channel,
  firstUnreadId,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onRetry,
  conversationId,
}: {
  messages: MessageDTO[]
  contact: Pick<ContactDTO, "id" | "name" | "avatarUrl">
  channel: Channel
  firstUnreadId: string | null
  hasOlder: boolean
  loadingOlder: boolean
  onLoadOlder: () => void
  onRetry: (message: MessageDTO) => void
  conversationId: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const nearBottom = useRef(true)
  const previousHeight = useRef<number | null>(null)
  const presence = usePresence(conversationId)
  const lastId = messages[messages.length - 1]?.id

  // Opening a conversation: jump to the first unread message, or the end.
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const divider = element.querySelector("[data-new-messages]")
    if (divider instanceof HTMLElement) element.scrollTop = Math.max(0, divider.offsetTop - 80)
    else element.scrollTop = element.scrollHeight
    nearBottom.current = true
  }, [conversationId])

  // New messages: follow along if the agent is at the bottom; keep position when older ones load.
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return
    if (previousHeight.current !== null) {
      element.scrollTop += element.scrollHeight - previousHeight.current
      previousHeight.current = null
    } else if (nearBottom.current) {
      element.scrollTop = element.scrollHeight
    }
  }, [messages.length, lastId, presence.contactTyping])

  return (
    <div
      ref={scrollRef}
      onScroll={(event) => {
        const element = event.currentTarget
        nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120
        if (element.scrollTop < 200 && hasOlder && !loadingOlder) {
          previousHeight.current = element.scrollHeight
          onLoadOlder()
        }
      }}
      className="min-h-0 flex-1 overflow-y-auto px-3 pt-[19px] pb-4 [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin] sm:pr-4 sm:pl-[26px]"
    >
      {hasOlder ? (
        <div className="flex justify-center pb-4">
          <button
            type="button"
            onClick={() => {
              previousHeight.current = scrollRef.current?.scrollHeight ?? null
              onLoadOlder()
            }}
            disabled={loadingOlder}
            className="inline-flex items-center gap-2 rounded-full border border-desk-line bg-desk-surface px-3.5 py-1 text-[12px] font-medium text-desk-ink-2 hover:bg-desk-subtle"
          >
            {loadingOlder ? <IconLoader2 className="size-3.5 animate-spin" /> : null}
            Load earlier messages
          </button>
        </div>
      ) : null}
      <ol className="flex flex-col gap-[14px]" aria-label="Messages">
        {messages.map((message, index) => {
          const previous = messages[index - 1]
          const newDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt)
          const grouped =
            !newDay &&
            previous &&
            previous.type === message.type &&
            previous.sender?.id === message.sender?.id &&
            new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 5 * 60_000
          return (
            <Fragment key={message.id}>
              {newDay ? <DateSeparator iso={message.createdAt} /> : null}
              {message.id === firstUnreadId ? <NewMessagesDivider /> : null}
              <MessageRow message={message} contact={contact} channel={channel} grouped={Boolean(grouped)} onRetry={onRetry} />
            </Fragment>
          )
        })}
        {presence.contactTyping ? (
          <li className="flex items-center gap-[13px]" aria-live="polite">
            <ContactAvatar contact={contact} size={36} soft className="hidden text-[13px] sm:inline-flex" />
            <span className="inline-flex items-center gap-1 rounded-[14px] bg-desk-bubble px-4 py-3">
              {[0, 150, 300].map((delay) => (
                <span key={delay} className="size-1.5 animate-bounce rounded-full bg-desk-ink-3 motion-reduce:animate-none" style={{ animationDelay: `${delay}ms` }} />
              ))}
              <span className="sr-only">{contact.name} is typing</span>
            </span>
          </li>
        ) : null}
      </ol>
    </div>
  )
}

function DateSeparator({ iso }: { iso: string }) {
  return (
    <li className="flex justify-center" aria-hidden="true">
      <span className="rounded-full bg-[#eff0f6] px-[18px] py-[5px] text-[12px] font-medium text-[#2f4272] dark:bg-desk-subtle dark:text-desk-ink-2">{formatDay(iso)}</span>
    </li>
  )
}

function NewMessagesDivider() {
  return (
    <li data-new-messages className="-my-1 flex items-center gap-3" role="separator" aria-label="New messages">
      <span className="h-px flex-1 bg-desk-line" />
      <span className="rounded-full border border-desk-line bg-desk-surface px-3.5 py-[3px] text-[11.5px] font-medium text-[#4f6084] dark:text-desk-ink-3">New messages</span>
      <span className="h-px flex-1 bg-desk-line" />
    </li>
  )
}

function DeliveryState({ message }: { message: MessageDTO }) {
  if (message.status === "pending") return <IconClock className="size-3.5 text-desk-ink-4" aria-label="Sending" />
  if (message.status === "failed") return <IconAlertTriangleFilled className="size-3.5 text-[#e5372b]" aria-label="Not delivered" />
  if (message.status === "sent") return <IconCheck className="size-3.5 text-desk-ink-4" aria-label="Sent" />
  return <IconChecks className={cn("size-3.5", message.status === "read" ? "text-[#2181e9]" : "text-desk-ink-4")} aria-label={message.status === "read" ? "Read" : "Delivered"} />
}

function Attachments({ attachments, mine }: { attachments: AttachmentDTO[]; mine: boolean }) {
  if (!attachments.length) return null
  return (
    <div className={cn("flex flex-col gap-1.5", mine ? "items-end" : "items-start")}>
      {attachments.map((attachment) => {
        if (/^image\/(png|jpe?g|gif|webp)$/.test(attachment.contentType)) {
          return (
            <a key={attachment.id} href={attachment.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[10px] border border-desk-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed file URLs from our own API */}
              <img src={attachment.url} alt={attachment.fileName} loading="lazy" className="max-h-64 max-w-[min(320px,100%)] object-cover" />
            </a>
          )
        }
        if (/^audio\//.test(attachment.contentType)) {
          return <audio key={attachment.id} controls preload="none" src={attachment.url} className="h-10 max-w-[280px]" />
        }
        if (/^video\/(mp4|webm|quicktime)$/.test(attachment.contentType)) {
          return <video key={attachment.id} controls preload="metadata" src={attachment.url} className="max-h-64 max-w-[min(320px,100%)] rounded-[10px]" />
        }
        return (
          <a
            key={attachment.id}
            href={attachment.url}
            className="flex w-[260px] max-w-full items-center gap-2.5 rounded-[9px] border border-desk-line bg-desk-surface/80 px-3 py-2 text-desk-ink hover:bg-desk-subtle"
          >
            <IconFile className="size-4 shrink-0 text-desk-ink-3" />
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{attachment.fileName}</span>
            <span className="shrink-0 text-[11px] text-desk-ink-3">{formatBytes(attachment.size)}</span>
            <IconDownload className="size-3.5 shrink-0 text-desk-ink-3" />
          </a>
        )
      })}
    </div>
  )
}

function MessageRow({
  message,
  contact,
  channel,
  grouped,
  onRetry,
}: {
  message: MessageDTO
  contact: Pick<ContactDTO, "id" | "name" | "avatarUrl">
  channel: Channel
  grouped: boolean
  onRetry: (message: MessageDTO) => void
}) {
  const attributes = message.attributes as {
    automated?: boolean
    /** Sent from the channel's own app, like Meta Business Suite, and copied here. */
    echo?: boolean
    apiKey?: string
    template?: { name: string }
    csat?: { rating: number | null; comment: string | null }
    email?: { subject?: string; from?: string; cc?: string[]; hasQuotedText?: boolean }
    location?: { latitude: number; longitude: number; name?: string; address?: string }
    reaction?: unknown
  }

  if (message.type === "activity") {
    return (
      <li className="flex justify-center px-6 text-center">
        <span className="text-[12px] text-desk-ink-3">
          <MessageText text={message.body} className="inline" /> <span className="tabular-nums">· {formatTime(message.createdAt)}</span>
        </span>
      </li>
    )
  }

  const outgoing = message.type === "outgoing" || message.type === "note"
  const note = message.type === "note"
  const echo = Boolean(attributes.echo)
  const automated = !echo && (attributes.automated || (outgoing && message.senderType === "system"))
  const EchoIcon = channel === "instagram" ? IconBrandInstagram : IconBrandMessenger
  const avatar = outgoing ? (
    message.sender ? (
      <AgentAvatar agent={message.sender} size={36} className="mt-1.5 hidden sm:inline-flex" />
    ) : echo ? (
      <span className="mt-1.5 hidden size-9 shrink-0 items-center justify-center rounded-full bg-desk-subtle text-desk-ink-2 sm:inline-flex" title="Sent outside RelayDesk">
        <EchoIcon className="size-[18px]" />
      </span>
    ) : (
      <span className="mt-1.5 hidden size-9 shrink-0 items-center justify-center rounded-full bg-desk-subtle text-desk-ink-2 sm:inline-flex" title="Sent automatically">
        <IconRobot className="size-[18px]" />
      </span>
    )
  ) : (
    <ContactAvatar contact={contact} size={36} soft className="mt-1.5 hidden text-[13px] sm:inline-flex" />
  )

  return (
    <li className={cn("flex items-start gap-[13px]", outgoing && "flex-row-reverse", grouped && "-mt-2")}>
      {grouped ? <span className="hidden w-9 shrink-0 sm:block" /> : avatar}
      <div className={cn("flex max-w-[min(520px,85%)] min-w-0 flex-col gap-1.5", outgoing ? "items-end" : "items-start")}>
        {note || automated || echo || attributes.template || (attributes.email && !grouped) ? (
          <span className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-desk-ink-3">
            {note ? (
              <>
                <IconLock className="size-3" /> Private note{message.sender ? ` · ${message.sender.name}` : ""}
              </>
            ) : attributes.template ? (
              <>
                <IconTemplate className="size-3" /> Template “{attributes.template.name}”{message.sender ? ` · ${message.sender.name}` : ""}
              </>
            ) : echo ? (
              <>
                <EchoIcon className="size-3" /> Sent outside RelayDesk
              </>
            ) : automated ? (
              <>
                <IconRobot className="size-3" /> {attributes.apiKey ? `Sent via API · ${attributes.apiKey}` : "Sent automatically"}
              </>
            ) : attributes.email ? (
              <>
                <IconMail className="size-3" /> {attributes.email.from ?? "Email"}
                {attributes.email.cc?.length ? ` · cc ${attributes.email.cc.join(", ")}` : ""}
              </>
            ) : null}
          </span>
        ) : null}
        {message.body || attributes.location ? (
          <div
            className={cn(
              "rounded-[14px] px-[17px] py-2.5 text-[13px] leading-[21px]",
              note
                ? "border border-[#f3d98b] bg-[#fff6dc] text-[#3d2f0f] dark:border-brand-400/30 dark:bg-brand-400/10 dark:text-[#f3e3c3]"
                : outgoing
                  ? "bg-brand-200 text-[#2a2116] dark:bg-brand-400/15 dark:text-[#f3e3c3]"
                  : "bg-desk-bubble text-[#0e1330] dark:text-desk-ink"
            )}
          >
            {attributes.location ? (
              <a
                href={`https://www.openstreetmap.org/?mlat=${attributes.location.latitude}&mlon=${attributes.location.longitude}#map=16/${attributes.location.latitude}/${attributes.location.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-1 flex items-center gap-1.5 font-medium underline underline-offset-2"
              >
                <IconMapPin className="size-4" /> {attributes.location.name || attributes.location.address || "Shared a location"}
              </a>
            ) : null}
            {message.body ? <MessageText text={message.body} /> : null}
            {attributes.csat?.rating ? (
              <p className="mt-1.5 border-t border-black/10 pt-1.5 text-[12px] font-medium">
                Rated {attributes.csat.rating}/5{attributes.csat.comment ? ` · “${attributes.csat.comment}”` : ""}
              </p>
            ) : null}
            {message.html && channel === "email" ? <OriginalEmail html={message.html} subject={attributes.email?.subject} quoted={attributes.email?.hasQuotedText} /> : null}
          </div>
        ) : null}
        <Attachments attachments={message.attachments} mine={outgoing} />
        <span className={cn("flex items-center gap-1 px-1 text-[10.5px] text-desk-ink-3 tabular-nums", outgoing && "flex-row-reverse")}>
          {formatTime(message.createdAt)}
          {message.type === "outgoing" ? <DeliveryState message={message} /> : null}
        </span>
        {message.status === "failed" ? (
          <div className="flex max-w-full items-center gap-2 rounded-[9px] border border-[#f8cdd0] bg-[#fde6e8] px-3 py-1.5 text-[12px] text-[#c42b24] dark:border-red-400/25 dark:bg-red-400/10 dark:text-red-300">
            <span className="min-w-0 flex-1">{message.error ?? "This message wasn't delivered."}</span>
            {!message.id.startsWith("temp-") ? (
              <button type="button" onClick={() => onRetry(message)} className="inline-flex shrink-0 items-center gap-1 font-semibold hover:underline">
                <IconRefresh className="size-3.5" /> Retry
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  )
}

/**
 * The email as the customer wrote it, in a sandboxed frame (no scripts, no access to the app).
 * Remote images are blocked until asked for, so senders can't track when we read their mail.
 */
function OriginalEmail({ html, subject, quoted }: { html: string; subject?: string; quoted?: boolean }) {
  const [open, setOpen] = useState(false)
  const [images, setImages] = useState(false)
  const document = useMemo(() => {
    const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data: cid:${images ? " https: http:" : ""}; font-src data:`
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{margin:16px;font:14px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c2333;word-wrap:break-word}img{max-width:100%;height:auto}blockquote{margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex;color:#555}</style></head><body>${html}</body></html>`
  }, [html, images])
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(400)
  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => {
      try {
        const body = frame.current?.contentDocument?.body
        if (body) setHeight(Math.min(Math.max(body.scrollHeight + 32, 200), 4000))
      } catch {}
    }, 300)
    return () => clearInterval(timer)
  }, [open, document])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-1.5 block text-[11.5px] font-medium text-[#1264d6] hover:underline dark:text-blue-400">
        {quoted ? "Show full email (with quoted text)" : "Show original email"}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] gap-3 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="border-b px-5 pt-4 pb-3">
            <DialogTitle className="truncate pr-8 text-base">{subject || "Original email"}</DialogTitle>
            <DialogDescription className="flex items-center justify-between gap-3">
              <span>Shown safely: scripts are off{images ? "." : " and remote images are blocked."}</span>
              {!images ? (
                <button type="button" onClick={() => setImages(true)} className="shrink-0 font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                  Show images
                </button>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[calc(90dvh-90px)] overflow-y-auto bg-white">
            {/* allow-same-origin only so we can measure the height; there are no scripts to abuse it. */}
            <iframe ref={frame} title="Original email" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={document} className="block w-full border-0" style={{ height }} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
