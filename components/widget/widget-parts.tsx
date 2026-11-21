"use client"

import { useState } from "react"
import { IconFile, IconLoader2 } from "@tabler/icons-react"

import { RATINGS } from "@/lib/shared/csat"
import type { AttachmentDTO } from "@/lib/shared/dto"
import { cn } from "@/lib/utils"

import { formatBytes, initials, isImage, type ChatMessage } from "./widget-utils"

export function Avatar({ name, src, size = 28, className }: { name: string; src: string | null; size?: number; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed file URLs from our own API
    <img src={src} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-200 font-semibold text-zinc-700", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ agents, ring }: { agents: { name: string; avatarUrl: string | null }[]; ring: string }) {
  if (!agents.length) return null
  return (
    <div className="flex -space-x-2">
      {agents.map((agent, index) => (
        <span key={`${agent.name}-${index}`} className="rounded-full" style={{ boxShadow: `0 0 0 2px ${ring}` }} title={agent.name}>
          <Avatar name={agent.name} src={agent.avatarUrl} size={30} />
        </span>
      ))}
    </div>
  )
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,:;!?)\]]/g

/** Plain text with links made clickable. React escapes everything else. */
export function RichText({ text, mine }: { text: string; mine?: boolean }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0
    if (start > last) parts.push(text.slice(last, start))
    parts.push(
      <a key={start} href={match[0]} target="_blank" rel="noopener noreferrer nofollow" className={cn("underline underline-offset-2 break-all", mine ? "" : "text-zinc-900")}>
        {match[0]}
      </a>
    )
    last = start + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <span className="whitespace-pre-wrap break-words">{parts}</span>
}

export function AttachmentList({ attachments, mine }: { attachments: AttachmentDTO[]; mine: boolean }) {
  if (!attachments.length) return null
  return (
    <div className={cn("flex flex-col gap-1.5", mine ? "items-end" : "items-start")}>
      {attachments.map((attachment) =>
        isImage(attachment) ? (
          <a key={attachment.id} href={attachment.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-black/5">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed file URLs from our own API */}
            <img src={attachment.url} alt={attachment.fileName} className="max-h-56 max-w-[220px] object-cover" loading="lazy" />
          </a>
        ) : (
          <a
            key={attachment.id}
            href={attachment.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex max-w-[240px] items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-left text-zinc-800 transition-colors hover:bg-zinc-50"
          >
            <IconFile className="size-5 shrink-0 text-zinc-500" stroke={1.6} />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">{attachment.fileName}</span>
              <span className="block text-[11px] text-zinc-500">{formatBytes(attachment.size)}</span>
            </span>
          </a>
        )
      )}
    </div>
  )
}

export function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-hidden>
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1.5 animate-bounce rounded-full bg-zinc-400 motion-reduce:animate-none" style={{ animationDelay: `${delay}ms`, animationDuration: "1s" }} />
      ))}
    </span>
  )
}

/** The satisfaction survey sent after a conversation is resolved, answered right in the chat. */
export function CsatCard({
  message,
  color,
  textOnColor,
  onSubmit,
}: {
  message: ChatMessage
  color: string
  textOnColor: string
  onSubmit: (rating: number, comment: string) => Promise<void>
}) {
  const answered = message.csat?.rating ?? null
  const [rating, setRating] = useState<number | null>(null)
  const [comment, setComment] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (answered) {
    const choice = RATINGS.find((item) => item.value === answered)
    return (
      <div className="w-full rounded-2xl border border-zinc-200 bg-white p-4 text-center">
        <div className="text-3xl leading-none">{choice?.emoji}</div>
        <p className="mt-2 text-[13px] font-medium text-zinc-900">Thanks for letting us know</p>
        <p className="mt-0.5 text-[12px] text-zinc-500">You rated this conversation “{choice?.label}”.</p>
        {message.csat?.comment ? <p className="mt-2 text-[12px] text-zinc-600 italic">“{message.csat.comment}”</p> : null}
      </div>
    )
  }

  async function submit() {
    if (!rating) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit(rating, comment.trim())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't send your rating.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full rounded-2xl border border-zinc-200 bg-white p-4">
      <p className="text-center text-[13px] font-medium text-zinc-900">{message.body}</p>
      <div className="mt-3 flex justify-center gap-1.5" role="radiogroup" aria-label="Rate this conversation">
        {RATINGS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={rating === item.value}
            aria-label={item.label}
            title={item.label}
            onClick={() => setRating(item.value)}
            className={cn(
              "flex size-10 items-center justify-center rounded-full text-2xl transition-all",
              rating === null ? "hover:scale-110" : rating === item.value ? "scale-110 bg-zinc-100" : "opacity-40 grayscale hover:opacity-80"
            )}
          >
            {item.emoji}
          </button>
        ))}
      </div>
      {rating ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Anything you'd like to add? (optional)"
            className="w-full resize-none rounded-xl border border-zinc-200 px-3 py-2 text-[13px] text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-zinc-400 pointer-coarse:text-[16px]"
          />
          {error ? <p className="text-[12px] text-red-600">{error}</p> : null}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-semibold transition-opacity disabled:opacity-60"
            style={{ background: color, color: textOnColor }}
          >
            {busy ? <IconLoader2 className="size-4 animate-spin" /> : null}
            Send feedback
          </button>
        </div>
      ) : null}
    </div>
  )
}
