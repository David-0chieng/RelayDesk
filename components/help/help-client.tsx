"use client"

import { useEffect, useRef, useState } from "react"
import { IconMessageCircle, IconThumbDown, IconThumbUp } from "@tabler/icons-react"

declare global {
  interface Window {
    RelayDesk?: { open: () => void }
  }
}

const track = (articleId: string, event: "view" | "helpful" | "not_helpful") =>
  fetch(`/api/help/articles/${articleId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event }), keepalive: true }).catch(() => {})

/** Counts a view once the article has actually been shown (not on prefetch). */
export function ViewPing({ articleId }: { articleId: string }) {
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current) return
    sent.current = true
    void track(articleId, "view")
  }, [articleId])
  return null
}

export function ChatButton({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => window.RelayDesk?.open()}>
      {children ?? (
        <>
          <IconMessageCircle className="size-4" /> Chat with us
        </>
      )}
    </button>
  )
}

export function ArticleFeedback({ articleId, canChat }: { articleId: string; canChat: boolean }) {
  const [answer, setAnswer] = useState<null | "yes" | "no">(null)
  const vote = (value: "yes" | "no") => {
    setAnswer(value)
    void track(articleId, value === "yes" ? "helpful" : "not_helpful")
  }
  return (
    <div className="rounded-2xl border border-[#e6e8ee] bg-white px-5 py-4 sm:px-6" aria-live="polite">
      {answer === null ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] font-medium text-[#1f2433]">Was this article helpful?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => vote("yes")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dfe2ea] px-3.5 text-[14px] font-medium text-[#2a3142] transition-colors hover:border-[#c9cdd8] hover:bg-[#f7f8fa]">
              <IconThumbUp className="size-4" /> Yes
            </button>
            <button type="button" onClick={() => vote("no")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dfe2ea] px-3.5 text-[14px] font-medium text-[#2a3142] transition-colors hover:border-[#c9cdd8] hover:bg-[#f7f8fa]">
              <IconThumbDown className="size-4" /> No
            </button>
          </div>
        </div>
      ) : answer === "yes" ? (
        <p className="text-[15px] text-[#2a3142]">Glad it helped. Thanks for letting us know!</p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] text-[#2a3142]">Sorry about that. Thanks for telling us, we&apos;ll improve it.{canChat ? " Want to ask someone instead?" : ""}</p>
          {canChat ? (
            <ChatButton className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--hc-accent)] px-3.5 text-[14px] font-semibold text-[var(--hc-on-accent)] hover:opacity-90" />
          ) : null}
        </div>
      )}
    </div>
  )
}
