"use client"

import { useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  IconAlertCircle,
  IconChevronDown,
  IconDots,
  IconFileText,
  IconLoader2,
  IconLock,
  IconMoodSmile,
  IconPaperclip,
  IconSend,
  IconTemplate,
  IconX,
  IconBolt,
} from "@tabler/icons-react"

import type { AttachmentDTO, CannedResponseDTO, ConversationDTO, MessageDTO } from "@/lib/shared/dto"
import { api, errorMessage } from "@/lib/client/api"
import { applyConversation, applyMessage, keys, useDesk, type MessagePage } from "@/lib/client/desk-data"
import { fillVariables, firstName, formatBytes } from "@/lib/client/format"
import { variablesFor } from "@/lib/shared/variables"
import { useToast } from "@/lib/client/toast"
import { useConversationActions } from "@/components/desk/inbox/actions"
import { ArticlePicker } from "@/components/desk/inbox/article-picker"
import { AgentAvatar } from "@/components/desk/parts"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const EMOJI = ["👋", "🙏", "😊", "👍", "🙌", "🎉", "✅", "❤️", "😅", "🤝", "⏳", "📦", "💳", "🔒", "📞", "✨"]
const MAX_FILES = 10
const MAX_BYTES = 4 * 1024 * 1024

const toolButton =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[#1b2340] outline-none transition-colors hover:bg-desk-subtle focus-visible:ring-2 focus-visible:ring-brand-400/50 dark:text-desk-ink-2 [&_svg]:size-5"

type Upload = { localId: string; name: string; size: number; attachment?: AttachmentDTO; error?: string }
type Picker = { kind: "canned" | "mention"; query: string; start: number; index: number } | null

const draftKey = (conversationId: string) => `relaydesk:draft:${conversationId}`

// Ids and timestamps for things created in event handlers (kept out of render).
let sequence = 0
const localId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(++sequence).toString(36)}`
const nowIso = () => new Date().toISOString()
const nowMs = () => Date.now()

function readDraft(conversationId: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(conversationId)) ?? "null") as { text: string; note: boolean } | null
    return saved ?? { text: "", note: false }
  } catch {
    return { text: "", note: false }
  }
}

export function Composer({ conversation, focusSignal }: { conversation: ConversationDTO; focusSignal?: { mode: "reply" | "note"; at: number } }) {
  const desk = useDesk()
  const client = useQueryClient()
  const toast = useToast()
  const actions = useConversationActions()
  const [initial] = useState(() => (typeof window === "undefined" ? { text: "", note: false } : readDraft(conversation.id)))
  const [text, setText] = useState(initial.text)
  const [note, setNote] = useState(initial.note)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [picker, setPicker] = useState<Picker>(null)
  const [sending, setSending] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const mentions = useRef(new Map<string, string>())
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const typing = useRef({ sentAt: 0, active: false, timer: undefined as ReturnType<typeof setTimeout> | undefined })

  const isEmail = conversation.channel === "email"
  const windowClosed = !conversation.replyWindow.open
  const replyBlocked = !note && windowClosed
  const quick = useMemo(() => {
    const pinned = desk.cannedResponses.filter((item) => item.pinned)
    return (pinned.length ? pinned : desk.cannedResponses).slice(0, 3)
  }, [desk.cannedResponses])

  const variables = useMemo(
    () =>
      variablesFor({
        contact: conversation.contact,
        agent: desk.me,
        conversationNumber: conversation.number,
        inboxName: desk.inboxesById.get(conversation.inboxId)?.name ?? "",
      }),
    [conversation, desk]
  )

  // Save the draft as it's typed, so switching conversations doesn't lose it.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        if (text.trim()) localStorage.setItem(draftKey(conversation.id), JSON.stringify({ text, note }))
        else localStorage.removeItem(draftKey(conversation.id))
      } catch {}
    }, 300)
    return () => clearTimeout(timer)
  }, [conversation.id, text, note])

  useLayoutEffect(() => {
    const element = textareaRef.current
    if (!element) return
    element.style.height = "auto"
    if (element.scrollHeight > 0) element.style.height = `${Math.min(element.scrollHeight, 220)}px`
  }, [text])

  // Keyboard shortcuts from the pane: Alt+L (reply) and Alt+P (private note).
  useEffect(() => {
    if (!focusSignal) return
    const frame = requestAnimationFrame(() => {
      setNote(focusSignal.mode === "note")
      textareaRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [focusSignal])

  useEffect(() => {
    const state = typing.current
    return () => {
      clearTimeout(state.timer)
      if (state.active) void api.post(`/api/app/conversations/${conversation.id}/typing`, { state: "viewing" }).catch(() => {})
    }
  }, [conversation.id])

  function noteTyping() {
    const state = typing.current
    clearTimeout(state.timer)
    state.timer = setTimeout(() => {
      state.active = false
      void api.post(`/api/app/conversations/${conversation.id}/typing`, { state: "viewing", note }).catch(() => {})
    }, 4000)
    if (!state.active || nowMs() - state.sentAt > 3000) {
      state.active = true
      state.sentAt = nowMs()
      void api.post(`/api/app/conversations/${conversation.id}/typing`, { state: "typing", note }).catch(() => {})
    }
  }

  function updatePicker(value: string, caret: number) {
    const before = value.slice(0, caret)
    const canned = /(^|\s)\/([\w-]*)$/.exec(before)
    if (canned && desk.cannedResponses.length) {
      setPicker({ kind: "canned", query: canned[2].toLowerCase(), start: caret - canned[2].length - 1, index: 0 })
      return
    }
    const mention = /(^|\s)@([\p{L}\p{N}._-]*)$/u.exec(before)
    if (mention && note) {
      setPicker({ kind: "mention", query: mention[2].toLowerCase(), start: caret - mention[2].length - 1, index: 0 })
      return
    }
    setPicker(null)
  }

  const cannedMatches = useMemo(() => {
    if (picker?.kind !== "canned") return []
    return desk.cannedResponses
      .filter((item) => item.shortCode.toLowerCase().includes(picker.query) || item.content.toLowerCase().includes(picker.query))
      .slice(0, 8)
  }, [picker, desk.cannedResponses])
  const mentionMatches = useMemo(() => {
    if (picker?.kind !== "mention") return []
    return desk.agents.filter((agent) => agent.id !== desk.me.id && agent.name.toLowerCase().includes(picker.query)).slice(0, 8)
  }, [picker, desk.agents, desk.me.id])
  const matches = picker?.kind === "canned" ? cannedMatches : mentionMatches

  function replaceRange(start: number, end: number, insert: string) {
    const next = text.slice(0, start) + insert + text.slice(end)
    setText(next)
    setPicker(null)
    requestAnimationFrame(() => {
      const element = textareaRef.current
      element?.focus()
      element?.setSelectionRange(start + insert.length, start + insert.length)
    })
  }

  function choose(index: number) {
    if (!picker) return
    const caret = textareaRef.current?.selectionStart ?? text.length
    if (picker.kind === "canned") {
      const item = cannedMatches[index]
      if (item) replaceRange(picker.start, caret, fillVariables(item.content, variables))
    } else {
      const agent = mentionMatches[index]
      if (agent) {
        mentions.current.set(agent.name, agent.id)
        replaceRange(picker.start, caret, `@${agent.name} `)
      }
    }
  }

  function insertAtCursor(snippet: string) {
    const element = textareaRef.current
    const start = element?.selectionStart ?? text.length
    const end = element?.selectionEnd ?? text.length
    replaceRange(start, end, snippet)
  }

  function applyCanned(item: CannedResponseDTO) {
    const filled = fillVariables(item.content, variables)
    const next = text.trim() ? `${text.trimEnd()} ${filled}` : filled
    setText(next)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(next.length, next.length)
    })
  }

  function addFiles(files: FileList | File[]) {
    const list = Array.from(files).slice(0, Math.max(0, MAX_FILES - uploads.length))
    for (const file of list) {
      const id = localId("upload")
      if (file.size > MAX_BYTES) {
        setUploads((current) => [...current, { localId: id, name: file.name, size: file.size, error: "Over 4 MB" }])
        continue
      }
      setUploads((current) => [...current, { localId: id, name: file.name, size: file.size }])
      const form = new FormData()
      form.set("file", file)
      api
        .post<AttachmentDTO>("/api/app/files", form)
        .then((attachment) => setUploads((current) => current.map((item) => (item.localId === id ? { ...item, attachment } : item))))
        .catch((error) => setUploads((current) => current.map((item) => (item.localId === id ? { ...item, error: errorMessage(error) } : item))))
    }
  }

  /** "@Maya Patel" typed via the picker becomes a real mention the server can notify. */
  function encodeMentions(value: string) {
    let result = value
    for (const [name, id] of mentions.current) {
      result = result.split(`@${name}`).join(`@[${name}](mention:${id})`)
    }
    return result
  }

  const uploading = uploads.some((item) => !item.attachment && !item.error)
  const ready = uploads.filter((item) => item.attachment)
  const canSend = !sending && !uploading && !replyBlocked && Boolean(text.trim() || ready.length)

  async function send(thenStatus?: "resolved" | "pending") {
    if (!canSend) return
    const body = note ? encodeMentions(text.trim()) : text.trim()
    const fileIds = ready.map((item) => item.attachment!.id)
    const tempId = localId("temp")
    const optimistic: MessageDTO = {
      id: tempId,
      conversationId: conversation.id,
      type: note ? "note" : "outgoing",
      senderType: "user",
      sender: { id: desk.me.id, name: desk.me.name, avatarUrl: desk.me.avatarUrl },
      body,
      html: null,
      attributes: {},
      status: "pending",
      error: null,
      attachments: ready.map((item) => item.attachment!),
      createdAt: nowIso(),
    }
    const previousText = text
    const previousUploads = uploads
    setSending(true)
    applyMessage(client, optimistic)
    setText("")
    setUploads([])
    mentions.current.clear()
    clearTimeout(typing.current.timer)
    typing.current.active = false
    try {
      const message = await api.post<MessageDTO>(`/api/app/conversations/${conversation.id}/messages`, { body, note, fileIds, thenStatus })
      client.setQueryData<InfiniteData<MessagePage>>(keys.messages(conversation.id), (old) =>
        old ? { ...old, pages: old.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== tempId) })) } : old
      )
      applyMessage(client, message)
      if (thenStatus) {
        const updated = await client.fetchQuery({ queryKey: keys.conversation(conversation.id), queryFn: () => api.get<ConversationDTO>(`/api/app/conversations/${conversation.id}`), staleTime: 0 })
        applyConversation(client, updated, desk.me.id)
        toast(thenStatus === "resolved" ? `Sent and resolved #${conversation.number}` : `Sent and marked #${conversation.number} as pending`)
      }
    } catch (error) {
      client.setQueryData<InfiniteData<MessagePage>>(keys.messages(conversation.id), (old) =>
        old ? { ...old, pages: old.pages.map((page) => ({ ...page, items: page.items.filter((item) => item.id !== tempId) })) } : old
      )
      setText(previousText)
      setUploads(previousUploads)
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setSending(false)
    }
  }

  const contactLabel = conversation.contact.email ?? conversation.contact.phone ?? conversation.contact.name
  const sendKeyHint = isEmail ? "⌘/Ctrl + Enter to send" : "Enter to send · Shift + Enter for a new line"

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
      className={cn(
        "relative shrink-0 rounded-xl border bg-desk-surface px-3 pt-2.5 pb-2.5 shadow-[0_1px_2px_rgb(16_24_40/0.04)] transition-colors sm:px-4",
        note ? "border-[#f3d98b] bg-[#fffaeb] dark:border-brand-400/30 dark:bg-[#2b2416]" : "border-desk-line"
      )}
    >
      <div className="mb-2 flex items-center gap-1">
        <div role="tablist" aria-label="Message type" className="flex gap-1 rounded-[9px] bg-desk-subtle p-0.5">
          {[
            { value: false, label: "Reply" },
            { value: true, label: "Private note" },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              aria-selected={note === tab.value}
              onClick={() => {
                setNote(tab.value)
                setPicker(null)
                textareaRef.current?.focus()
              }}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-medium text-desk-ink-2 transition-colors",
                note === tab.value && (tab.value ? "bg-[#fde7a8] text-[#5c4300] dark:bg-brand-400/25 dark:text-brand-200" : "bg-desk-surface text-desk-ink shadow-sm")
              )}
            >
              {tab.value ? <IconLock className="size-3.5" /> : null}
              {tab.label}
            </button>
          ))}
        </div>
        <span className="ml-auto truncate pl-2 text-[11.5px] text-desk-ink-3">
          {note ? "Only your team can see this" : isEmail ? `To ${contactLabel}` : `To ${conversation.contact.name}`}
        </span>
      </div>

      {replyBlocked ? (
        <div className="mb-2 flex items-start gap-2.5 rounded-lg border border-[#f8d9a0] bg-[#fff7e6] px-3 py-2 text-[12.5px] text-[#7a4b00] dark:border-brand-400/25 dark:bg-brand-400/10 dark:text-brand-200">
          <IconAlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            {conversation.replyWindow.reason ?? "This customer can't receive a free-form reply right now."}{" "}
            {conversation.replyWindow.templatesAllowed ? (
              <button type="button" onClick={() => setTemplateOpen(true)} className="font-semibold underline underline-offset-2">
                Send a template
              </button>
            ) : null}
          </span>
        </div>
      ) : null}

      {uploads.length ? (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {uploads.map((item) => (
            <span
              key={item.localId}
              className={cn(
                "inline-flex max-w-[220px] items-center gap-2 rounded-lg border py-1 pr-1 pl-2.5 text-[12px]",
                item.error ? "border-red-200 bg-red-50 text-red-700 dark:border-red-400/25 dark:bg-red-400/10 dark:text-red-300" : "border-desk-line bg-desk-subtle"
              )}
              title={item.error ?? item.name}
            >
              {item.attachment || item.error ? <IconFileText className="size-3.5 shrink-0 text-desk-ink-3" /> : <IconLoader2 className="size-3.5 shrink-0 animate-spin text-desk-ink-3" />}
              <span className="truncate font-medium">{item.name}</span>
              <span className="shrink-0 opacity-70">{item.error ?? formatBytes(item.size)}</span>
              <button
                type="button"
                onClick={() => setUploads((current) => current.filter((upload) => upload.localId !== item.localId))}
                className="inline-flex size-5 items-center justify-center rounded text-desk-ink-3 hover:bg-desk-line hover:text-desk-ink"
                aria-label={`Remove ${item.name}`}
              >
                <IconX className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {picker && matches.length ? (
        <div className="absolute right-3 bottom-[calc(100%-6px)] left-3 z-20 max-h-64 overflow-y-auto rounded-xl border border-desk-line bg-popover p-1 shadow-lg sm:right-auto sm:w-[420px]">
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-desk-ink-3">{picker.kind === "canned" ? "Saved replies" : "Mention a teammate"}</p>
          {picker.kind === "canned"
            ? cannedMatches.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(index)}
                  className={cn("block w-full rounded-lg px-2.5 py-1.5 text-left", index === picker.index ? "bg-accent" : "hover:bg-accent/60")}
                >
                  <span className="block text-[12.5px] font-semibold">/{item.shortCode}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">{item.content}</span>
                </button>
              ))
            : mentionMatches.map((agent, index) => (
                <button
                  key={agent.id}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(index)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left", index === picker.index ? "bg-accent" : "hover:bg-accent/60")}
                >
                  <AgentAvatar agent={agent} size={24} />
                  <span className="text-[13px] font-medium">{agent.name}</span>
                  <span className="text-xs text-muted-foreground">{agent.jobTitle}</span>
                </button>
              ))}
        </div>
      ) : null}

      <div className="flex items-end gap-2.5">
        <div className="flex min-h-[46px] min-w-0 flex-1 items-end rounded-[12px] border border-[#e3e6ef] bg-desk-surface px-1 py-[4px] transition-[border-color,box-shadow] focus-within:border-brand-400 focus-within:ring-3 focus-within:ring-brand-400/20 dark:border-desk-line">
          <button type="button" className={toolButton} onClick={() => fileRef.current?.click()} aria-label="Attach files" title="Attach files" disabled={uploads.length >= MAX_FILES}>
            <IconPaperclip stroke={1.75} />
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files)
              event.target.value = ""
            }}
          />
          <Popover>
            <PopoverTrigger className={cn(toolButton, "hidden sm:inline-flex")} aria-label="Insert emoji">
              <IconMoodSmile stroke={1.75} />
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-auto p-1.5">
              <div className="grid grid-cols-8 gap-0.5">
                {EMOJI.map((emoji) => (
                  <button key={emoji} type="button" onClick={() => insertAtCursor(emoji)} className="inline-flex size-8 items-center justify-center rounded-md text-lg hover:bg-accent">
                    {emoji}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <ArticlePicker className={cn(toolButton, "hidden sm:inline-flex")} onPick={(article) => insertAtCursor(`${article.title}: ${article.url}`)} />
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            disabled={replyBlocked}
            onChange={(event) => {
              setText(event.target.value)
              updatePicker(event.target.value, event.target.selectionStart)
              if (event.target.value.trim()) noteTyping()
            }}
            onPaste={(event) => {
              if (event.clipboardData.files.length) {
                event.preventDefault()
                addFiles(event.clipboardData.files)
              }
            }}
            onKeyDown={(event) => {
              if (picker && matches.length) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault()
                  const step = event.key === "ArrowDown" ? 1 : -1
                  setPicker({ ...picker, index: (picker.index + step + matches.length) % matches.length })
                  return
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault()
                  choose(picker.index)
                  return
                }
                if (event.key === "Escape") {
                  event.preventDefault()
                  setPicker(null)
                  return
                }
              }
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                const modifier = event.metaKey || event.ctrlKey
                if (modifier || (!isEmail && !event.shiftKey)) {
                  event.preventDefault()
                  void send()
                }
              }
            }}
            onBlur={() => setPicker(null)}
            placeholder={
              replyBlocked
                ? "Replies are paused for this conversation"
                : note
                  ? "Write a private note… Type @ to mention a teammate"
                  : `Reply to ${firstName(conversation.contact.name)}… Type / for saved replies`
            }
            aria-label={note ? "Private note" : `Reply to ${conversation.contact.name}`}
            className="max-h-[220px] min-w-0 flex-1 resize-none self-center bg-transparent px-2 py-[7px] text-[13px] leading-5 text-desk-ink outline-none placeholder:text-desk-ink-3 disabled:cursor-not-allowed"
          />
          {desk.cannedResponses.length ? (
            <SavedReplies onPick={applyCanned}>
              <PopoverTrigger className={cn(toolButton, "bg-desk-subtle text-[#a8700f] hover:bg-desk-line/70 dark:text-brand-400")} aria-label="Saved replies" title="Saved replies">
                <IconBolt className="fill-current" stroke={1.5} />
              </PopoverTrigger>
            </SavedReplies>
          ) : null}
        </div>
        <div className="flex shrink-0">
          <button
            type="submit"
            disabled={!canSend}
            title={sendKeyHint}
            className={cn(
              "inline-flex h-[46px] items-center justify-center gap-2 rounded-l-[12px] px-3.5 text-white shadow-[0_1px_2px_rgb(120_70_20/0.25)] transition-[background-color,opacity] outline-none focus-visible:ring-3 focus-visible:ring-brand-400/50 disabled:cursor-default disabled:opacity-60",
              note ? "bg-[#b07d12] hover:bg-[#9a6c0d]" : "bg-brand-600 hover:bg-[#c07f42]"
            )}
            aria-label={note ? "Add note" : "Send"}
          >
            {sending ? <IconLoader2 className="size-5 animate-spin" /> : <IconSend className="size-5" stroke={1.9} />}
            <span className="hidden text-[13px] font-semibold xl:inline">{note ? "Add note" : "Send"}</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={!canSend || note}
              aria-label="More ways to send"
              className={cn(
                "inline-flex h-[46px] w-8 items-center justify-center rounded-r-[12px] border-l border-white/25 text-white outline-none disabled:cursor-default disabled:opacity-60",
                note ? "bg-[#b07d12]" : "bg-brand-600 hover:bg-[#c07f42]"
              )}
            >
              <IconChevronDown className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-52">
              <DropdownMenuItem onClick={() => void send("resolved")}>Send and resolve</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void send("pending")}>Send and mark as pending</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {quick.length && !note ? (
        <div className="mt-2.5 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] sm:gap-x-3 [&::-webkit-scrollbar]:hidden">
          {quick.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyCanned(item)}
              disabled={replyBlocked}
              title={item.content}
              className="h-8 max-w-[220px] shrink-0 truncate rounded-full bg-desk-subtle px-4 text-[11.5px] text-[#2a3762] transition-colors hover:bg-desk-line/80 disabled:opacity-50 dark:text-desk-ink-2"
            >
              {fillVariables(item.content, variables).split("\n")[0]}
            </button>
          ))}
          <SavedReplies onPick={applyCanned}>
            <PopoverTrigger
              className="inline-flex h-8 w-11 shrink-0 items-center justify-center rounded-full border border-desk-line bg-desk-surface text-desk-ink hover:bg-desk-subtle"
              aria-label="All saved replies"
            >
              <IconDots className="size-4" stroke={2.5} />
            </PopoverTrigger>
          </SavedReplies>
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[11.5px] text-[#20243d] dark:text-desk-ink-2">
          <Switch
            checked={conversation.muted}
            onCheckedChange={(checked) => void actions.update(conversation, { muted: checked }, { message: checked ? "Muted: new messages won't reopen it or notify anyone" : "Unmuted" })}
            className="data-checked:bg-brand-500 data-unchecked:bg-[#dfe2ec] dark:data-unchecked:bg-desk-line"
          />
          Mute this conversation
        </label>
        <span className="hidden text-[11px] text-desk-ink-4 lg:inline">{sendKeyHint}</span>
      </div>

      {conversation.channel === "whatsapp" ? (
        <TemplateDialog open={templateOpen} onOpenChange={setTemplateOpen} conversation={conversation} />
      ) : null}
    </form>
  )
}

function SavedReplies({ onPick, children }: { onPick: (item: CannedResponseDTO) => void; children: React.ReactNode }) {
  const { cannedResponses } = useDesk()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const list = cannedResponses.filter(
    (item) => !query || item.shortCode.toLowerCase().includes(query.toLowerCase()) || item.content.toLowerCase().includes(query.toLowerCase())
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {children}
      <PopoverContent side="top" align="end" className="w-80 gap-0 p-1.5">
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search saved replies"
          className="mb-1 h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-[13px] outline-none focus:border-ring"
        />
        <div className="max-h-72 overflow-y-auto">
          {list.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">No saved replies match. Admins can add them in Settings.</p> : null}
          {list.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onPick(item)
                setOpen(false)
                setQuery("")
              }}
              className="w-full rounded-md px-2 py-1.5 text-left hover:bg-accent"
            >
              <span className="block text-[13px] font-medium">/{item.shortCode}</span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{item.content}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface Template {
  name: string
  language: string
  status: string
  body: string
  params: number
}

/** WhatsApp only allows approved templates once the 24-hour window has closed. */
function TemplateDialog({ open, onOpenChange, conversation }: { open: boolean; onOpenChange: (open: boolean) => void; conversation: ConversationDTO }) {
  const client = useQueryClient()
  const toast = useToast()
  const templates = useQuery({
    queryKey: ["templates", conversation.inboxId],
    queryFn: () => api.get<Template[]>(`/api/app/inboxes/${conversation.inboxId}/templates`),
    enabled: open,
    staleTime: 5 * 60_000,
  })
  const [key, setKey] = useState("")
  const [params, setParams] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const template = templates.data?.find((item) => `${item.name}:${item.language}` === key)
  const preview = template ? template.body.replace(/\{\{(\d+)\}\}/g, (match, index: string) => params[Number(index) - 1] || match) : ""

  async function send() {
    if (!template) return
    if (params.slice(0, template.params).some((value) => !value?.trim()) && template.params > 0) {
      toast("Fill in every placeholder.", { tone: "error" })
      return
    }
    setSending(true)
    try {
      const message = await api.post<MessageDTO>(`/api/app/conversations/${conversation.id}/messages`, {
        body: "",
        template: { name: template.name, language: template.language, params: params.slice(0, template.params), preview },
      })
      applyMessage(client, message)
      onOpenChange(false)
      setKey("")
      setParams([])
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <IconTemplate className="size-4" /> Send a template
          </DialogTitle>
          <DialogDescription>More than 24 hours have passed since the customer last wrote, so WhatsApp only allows an approved template.</DialogDescription>
        </DialogHeader>
        {templates.isLoading ? (
          <p className="flex items-center gap-2 text-[13px] text-desk-ink-3">
            <IconLoader2 className="size-4 animate-spin" /> Loading templates…
          </p>
        ) : templates.isError ? (
          <p className="text-[13px] text-destructive">{errorMessage(templates.error)}</p>
        ) : (
          <div className="grid gap-3">
            <select
              value={key}
              onChange={(event) => {
                setKey(event.target.value)
                setParams([])
              }}
              className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring"
            >
              <option value="">Choose an approved template…</option>
              {templates.data
                ?.filter((item) => item.status === "APPROVED")
                .map((item) => (
                  <option key={`${item.name}:${item.language}`} value={`${item.name}:${item.language}`}>
                    {item.name} ({item.language})
                  </option>
                ))}
            </select>
            {template
              ? Array.from({ length: template.params }, (_, index) => (
                  <Input
                    key={index}
                    placeholder={`Value for {{${index + 1}}}`}
                    value={params[index] ?? ""}
                    onChange={(event) =>
                      setParams((list) => {
                        const next = list.slice()
                        next[index] = event.target.value
                        return next
                      })
                    }
                  />
                ))
              : null}
            {template ? <div className="rounded-lg bg-[#e7f8ee] px-3 py-2.5 text-[13px] whitespace-pre-wrap text-[#0f3d26] dark:bg-emerald-400/10 dark:text-emerald-100">{preview}</div> : null}
          </div>
        )}
        <DialogFooter className="-mx-5 -mb-5 p-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void send()} disabled={!template || sending} className="bg-brand-400 text-brand-950 hover:bg-brand-300">
            {sending ? <IconLoader2 className="size-4 animate-spin" /> : null}
            Send template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
