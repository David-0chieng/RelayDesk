"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { IconAlertCircle, IconArrowUp, IconClock, IconLoader2, IconMail, IconPaperclip, IconX } from "@tabler/icons-react"

import type { AttachmentDTO, WidgetMessageDTO } from "@/lib/shared/dto"
import { cn } from "@/lib/utils"

import { AttachmentList, Avatar, AvatarStack, CsatCard, RichText, TypingDots } from "./widget-parts"
import {
  EMAIL_PATTERN,
  REPLY_TIME_TEXT,
  WidgetRequestError,
  formatBytes,
  formatClock,
  formatOpening,
  readableOn,
  widgetRequest,
  type Availability,
  type ChatMessage,
  type Identity,
  type PageInfo,
  type SessionResponse,
  type WidgetLook,
} from "./widget-utils"

type Upload = {
  localId: string
  name: string
  size: number
  preview: string | null
  attachment?: AttachmentDTO
  error?: string
}

const MAX_FILE_BYTES = 4 * 1024 * 1024
const MAX_FILES = 5
const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/csv,.doc,.docx,.xls,.xlsx,audio/*,video/mp4,video/quicktime,video/webm"
const STREAM_EVENTS = ["message.created", "message.updated", "conversation.status", "typing"] as const

const noopSubscribe = () => () => {}
/** "embedded" inside a website's iframe, "standalone" when the chat link is opened directly. */
function useFrameMode() {
  return useSyncExternalStore(
    noopSubscribe,
    () => (window.parent !== window ? "embedded" : "standalone"),
    () => null
  )
}

const localId = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function upsert(list: ChatMessage[], message: ChatMessage) {
  const index = list.findIndex((item) => item.id === message.id)
  if (index >= 0) {
    const next = list.slice()
    next[index] = message
    return next
  }
  // The visitor's own message can arrive over the stream before the send request returns.
  if (message.type === "incoming") {
    const pending = list.findIndex((item) => item.sending && item.body === message.body)
    if (pending >= 0) {
      const next = list.slice()
      next[pending] = message
      return next
    }
  }
  return [...list, message]
}

function cleanText(value: unknown, max: number) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined
}

const cleanPage = (value: unknown): PageInfo => {
  const page = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
  return {
    url: cleanText(page.url, 2000),
    title: cleanText(page.title, 500),
    referrer: cleanText(page.referrer, 2000),
  }
}

const cleanIdentity = (value: unknown): Identity => {
  const identity = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
  const email = cleanText(identity.email, 200)
  const id = cleanText(identity.id, 120)
  const hash = cleanText(identity.hash, 128)
  return {
    name: cleanText(identity.name, 80),
    email: email && EMAIL_PATTERN.test(email) ? email : undefined,
    ...(id && hash ? { id, hash } : {}),
  }
}

type Row =
  | { kind: "divider"; key: string; label: string }
  | {
      kind: "message"
      key: string
      message: ChatMessage
      first: boolean
      last: boolean
    }

/** Groups consecutive messages from the same person, and marks where a new conversation began. */
function buildRows(messages: ChatMessage[]): Row[] {
  const rows: Row[] = []
  messages.forEach((message, index) => {
    const previous = messages[index - 1]
    const next = messages[index + 1]
    if (previous && previous.conversationId && message.conversationId && previous.conversationId !== message.conversationId) {
      rows.push({
        kind: "divider",
        key: `divider-${message.id}`,
        label: "New conversation",
      })
    }
    const sameGroup = (a: ChatMessage | undefined, b: ChatMessage | undefined) =>
      Boolean(
        a &&
        b &&
        !a.csat &&
        !b.csat &&
        a.type === b.type &&
        (a.sender?.name ?? "") === (b.sender?.name ?? "") &&
        a.conversationId === b.conversationId &&
        Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < 3 * 60_000
      )
    rows.push({
      kind: "message",
      key: message.localId ?? message.id,
      message,
      first: !sameGroup(previous, message),
      last: !sameGroup(message, next),
    })
  })
  return rows
}

export function WidgetApp({
  token,
  initialLook,
}: {
  token: string
  initialLook: {
    color: string
    title: string
    subtitle: string
    workspaceName: string
  }
}) {
  const base = `/api/widget/${encodeURIComponent(token)}`
  const storageKey = `relaydesk:visitor:${token}`
  const mode = useFrameMode()

  const [phase, setPhase] = useState<"connecting" | "ready" | "failed">("connecting")
  const [problem, setProblem] = useState<string | null>(null)
  const [look, setLook] = useState<WidgetLook | null>(null)
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [contact, setContact] = useState<SessionResponse["contact"]>(null)
  const [verification, setVerification] = useState<SessionResponse["verification"] | null>(null)
  const [conversation, setConversation] = useState<SessionResponse["conversation"]>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [open, setOpen] = useState(false)
  const [pageVisible, setPageVisible] = useState(true)
  const [agentTyping, setAgentTyping] = useState<string | null>(null)
  const [draft, setDraft] = useState("")
  const [uploads, setUploads] = useState<Upload[]>([])
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [followUp, setFollowUp] = useState<{
    value: string
    saving: boolean
    error: string | null
    dismissed: boolean
    saved: boolean
  }>({
    value: "",
    saving: false,
    error: null,
    dismissed: false,
    saved: false,
  })

  const visitorToken = useRef<string | null>(null)
  const parentOrigin = useRef<string | null>(null)
  const page = useRef<PageInfo>({})
  const identity = useRef<Identity>({})
  const contactRef = useRef<SessionResponse["contact"]>(null)
  const lastEventId = useRef(0)
  const stream = useRef<EventSource | null>(null)
  const reconnect = useRef<{
    timer?: ReturnType<typeof setTimeout>
    delay: number
  }>({ delay: 0 })
  const resyncRef = useRef<() => void>(() => {})
  const typingClear = useRef<ReturnType<typeof setTimeout>>(undefined)
  const myTyping = useRef<{
    active: boolean
    sentAt: number
    stop?: ReturnType<typeof setTimeout>
  }>({ active: false, sentAt: 0 })
  const started = useRef(false)
  const sessionSeq = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const nearBottom = useRef(true)

  const embedded = mode === "embedded"
  const isOpen = mode === "standalone" || open
  const color = look?.color ?? initialLook.color
  const onColor = readableOn(color)
  const workspaceName = availability?.workspaceName ?? initialLook.workspaceName

  useEffect(() => {
    contactRef.current = contact
  }, [contact])

  const postToHost = useCallback((message: Record<string, unknown>) => {
    if (window.parent === window || !parentOrigin.current) return
    window.parent.postMessage(message, parentOrigin.current === "null" ? "*" : parentOrigin.current)
  }, [])

  const rememberVisitor = useCallback(
    (value: string, active: boolean) => {
      visitorToken.current = value
      if (window.parent === window) {
        try {
          localStorage.setItem(storageKey, value)
        } catch {}
      } else {
        postToHost({ type: "relaydesk:visitor", visitorToken: value, active })
      }
    },
    [postToHost, storageKey]
  )

  /* ───────────── Live updates ───────────── */

  const handleEvent = useCallback((type: (typeof STREAM_EVENTS)[number], data: Record<string, unknown>) => {
    if (type === "message.created" || type === "message.updated") {
      const conversationId = String(data.conversationId)
      const message = {
        ...(data.message as WidgetMessageDTO),
        conversationId,
      }
      if (type === "message.created") setConversation((current) => (current?.id === conversationId ? current : { id: conversationId, status: "open" }))
      setMessages((list) => (type === "message.updated" && !list.some((item) => item.id === message.id) ? list : upsert(list, message)))
      if (message.type === "outgoing") {
        clearTimeout(typingClear.current)
        setAgentTyping(null)
      }
    } else if (type === "conversation.status") {
      setConversation((current) =>
        current && current.id === data.conversationId
          ? {
              ...current,
              status: data.status as NonNullable<typeof current>["status"],
            }
          : current
      )
    } else if (type === "typing") {
      clearTimeout(typingClear.current)
      if (data.typing) {
        setAgentTyping(typeof data.name === "string" && data.name ? data.name : "Someone")
        typingClear.current = setTimeout(() => setAgentTyping(null), 8000)
      } else {
        setAgentTyping(null)
      }
    }
  }, [])

  const connect = useCallback(() => {
    if (!visitorToken.current || stream.current) return
    clearTimeout(reconnect.current.timer)
    const source = new EventSource(`${base}/stream?visitor=${encodeURIComponent(visitorToken.current)}&after=${lastEventId.current}`)
    stream.current = source
    for (const type of STREAM_EVENTS) {
      source.addEventListener(type, (event) => {
        const message = event as MessageEvent<string>
        const id = Number(message.lastEventId)
        if (Number.isFinite(id) && id > lastEventId.current) lastEventId.current = id
        try {
          handleEvent(type, JSON.parse(message.data))
        } catch {}
      })
    }
    source.onopen = () => {
      reconnect.current.delay = 0
    }
    source.onerror = () => {
      // While the connection is CONNECTING the browser retries by itself (with Last-Event-ID).
      if (source.readyState !== EventSource.CLOSED) return
      source.close()
      stream.current = null
      reconnect.current.delay = Math.min(Math.max(reconnect.current.delay * 2, 2000), 30_000)
      reconnect.current.timer = setTimeout(() => resyncRef.current(), reconnect.current.delay)
    }
  }, [base, handleEvent])

  useEffect(
    () => () => {
      stream.current?.close()
      stream.current = null
      clearTimeout(reconnect.current.timer)
    },
    []
  )

  /* ───────────── Session ───────────── */

  const saveContact = useCallback(
    async (details: Identity) => {
      if (!visitorToken.current || (!details.name && !details.email)) return
      const result = await widgetRequest<{
        ok: boolean
        contact?: { name: string; email: string | null }
      }>(`${base}/contact`, {
        visitorToken: visitorToken.current,
        ...details,
      })
      if (result.contact) setContact(result.contact)
    },
    [base]
  )

  const loadSession = useCallback(async () => {
    // Signing in while a session is loading starts another; only the newest one counts.
    const seq = ++sessionSeq.current
    try {
      const known = identity.current
      const session = await widgetRequest<SessionResponse>(`${base}/session`, {
        visitorToken: visitorToken.current,
        origin: parentOrigin.current,
        user:
          known.id && known.hash
            ? {
                id: known.id,
                hash: known.hash,
                name: known.name,
                email: known.email,
              }
            : null,
      })
      if (seq !== sessionSeq.current) return
      // Signing in (or out) swaps the session: stop listening as the old visitor.
      if (session.visitorToken !== visitorToken.current && stream.current) {
        stream.current.close()
        stream.current = null
      }
      if (known.id && session.verification.failed)
        postToHost({
          type: "relaydesk:warn",
          message: "the signed-in user couldn't be verified (check the hash is HMAC-SHA256 of the id with this inbox's identity key), so they're chatting as a guest.",
        })
      else if (known.id && !session.verification.enabled)
        postToHost({
          type: "relaydesk:warn",
          message: "identity verification is off for this inbox, so the user id was ignored.",
        })
      setVerification(session.verification)
      setLook(session.config)
      setAvailability(session.availability)
      setContact(session.contact)
      setConversation(session.conversation)
      setMessages((list) => [
        ...session.messages.map((message) => ({
          ...message,
          conversationId: session.conversation?.id ?? null,
        })),
        ...list.filter((message) => message.localId),
      ])
      lastEventId.current = session.lastEventId
      rememberVisitor(session.visitorToken, Boolean(session.contact))
      setPhase("ready")
      setProblem(null)
      if (session.contact) {
        connect()
        if ((known.email && !session.contact.email) || (known.name && !session.contact.name)) void saveContact({ name: known.name, email: known.email }).catch(() => {})
      }
    } catch (error) {
      if (seq !== sessionSeq.current) return
      setProblem(error instanceof Error ? error.message : "The chat couldn't load.")
      setPhase((current) => (current === "ready" ? current : "failed"))
      // Already chatting and the connection dropped: keep trying quietly.
      if (contactRef.current) reconnect.current.timer = setTimeout(() => resyncRef.current(), 10_000)
    }
  }, [base, connect, postToHost, rememberVisitor, saveContact])

  useEffect(() => {
    resyncRef.current = () => void loadSession()
  }, [loadSession])

  const applyIdentity = useCallback(
    (details: Identity) => {
      const signedInAs = identity.current.id
      identity.current = { ...identity.current, ...details }
      if (details.name) setName((current) => current || details.name!)
      if (details.email) setEmail((current) => current || details.email!)
      // Someone signed in after the chat loaded: switch to their verified session (and history).
      // At start-up the first session request carries the identity, so there's nothing to redo.
      if (details.id && details.id !== signedInAs && sessionSeq.current > 0) {
        void loadSession()
        return
      }
      const known = contactRef.current
      if (known && ((details.email && !known.email) || (details.name && !known.name))) void saveContact({ name: details.name, email: details.email }).catch(() => {})
    },
    [saveContact, loadSession]
  )

  // Start up: standalone pages load right away; embedded ones wait for the website's details.
  useEffect(() => {
    if (!mode) return
    if (mode === "standalone") {
      if (started.current) return
      started.current = true
      const params = new URLSearchParams(window.location.search)
      const adopted = params.get("v")
      try {
        if (adopted) localStorage.setItem(storageKey, adopted)
        visitorToken.current = localStorage.getItem(storageKey)
      } catch {
        visitorToken.current = adopted
      }
      if (adopted) {
        params.delete("v")
        const rest = params.toString()
        window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""))
      }
      page.current = cleanPage({ referrer: document.referrer })
      void loadSession()
      return
    }

    function onMessage(event: MessageEvent) {
      if (event.source !== window.parent) return
      const data = event.data as Record<string, unknown> | null
      if (!data || typeof data !== "object" || typeof data.type !== "string" || !data.type.startsWith("relaydesk:")) return
      if (parentOrigin.current && event.origin !== parentOrigin.current) return
      if (data.type === "relaydesk:init") {
        if (started.current) return
        started.current = true
        parentOrigin.current = event.origin
        visitorToken.current = typeof data.visitorToken === "string" ? data.visitorToken : null
        page.current = cleanPage(data.page)
        setOpen(data.open === true)
        applyIdentity(cleanIdentity(data.identity))
        void loadSession()
        return
      }
      if (!started.current) return
      if (data.type === "relaydesk:visibility") {
        setOpen(data.open === true)
        if (data.page) page.current = cleanPage(data.page)
      } else if (data.type === "relaydesk:identify") {
        applyIdentity(cleanIdentity(data.identity))
      }
    }

    window.addEventListener("message", onMessage)
    if (!started.current) window.parent.postMessage({ type: "relaydesk:ready" }, "*")
    return () => window.removeEventListener("message", onMessage)
  }, [mode, storageKey, loadSession, applyIdentity])

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === "visible")
    document.addEventListener("visibilitychange", update)
    return () => document.removeEventListener("visibilitychange", update)
  }, [])

  /* ───────────── Unread, seen and focus ───────────── */

  const unread = useMemo(() => messages.filter((message) => message.type === "outgoing" && (message.status === "sent" || message.status === "delivered")), [messages])

  useEffect(() => {
    if (!isOpen || !pageVisible || !unread.length) return
    const timer = setTimeout(() => {
      setMessages((list) =>
        list.map((message) => (message.type === "outgoing" && (message.status === "sent" || message.status === "delivered") ? { ...message, status: "read" } : message))
      )
      if (visitorToken.current)
        void widgetRequest(`${base}/seen`, {
          visitorToken: visitorToken.current,
        }).catch(() => {})
    }, 600)
    return () => clearTimeout(timer)
  }, [isOpen, pageVisible, unread.length, base])

  useEffect(() => {
    if (!embedded) return
    const latest = unread[unread.length - 1]
    postToHost({
      type: "relaydesk:unread",
      count: isOpen ? 0 : unread.length,
      preview:
        !isOpen && latest
          ? {
              id: latest.id,
              name: latest.sender?.name ?? workspaceName,
              avatarUrl: latest.sender?.avatarUrl ?? null,
              body: latest.body ? latest.body.slice(0, 180) : latest.attachments.length ? "Sent you a file" : "",
            }
          : null,
    })
  }, [embedded, unread, isOpen, workspaceName, postToHost])

  useEffect(() => {
    if (!embedded) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") postToHost({ type: "relaydesk:close" })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [embedded, postToHost])

  useEffect(() => {
    if (!isOpen || phase !== "ready") return
    nearBottom.current = true
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
    // Don't pop up the keyboard on phones.
    if (!window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus({ preventScroll: true })
  }, [isOpen, phase])

  useEffect(() => {
    const list = listRef.current
    if (list && nearBottom.current) list.scrollTop = list.scrollHeight
  }, [messages, agentTyping, uploads.length])

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = "auto"
    input.style.height = `${Math.min(input.scrollHeight, 128)}px`
  }, [draft])

  /* ───────────── Typing ───────────── */

  const sendTyping = useCallback(
    (typing: boolean) => {
      if (!visitorToken.current) return
      void widgetRequest(`${base}/typing`, {
        visitorToken: visitorToken.current,
        typing,
      }).catch(() => {})
    },
    [base]
  )

  const stopTyping = useCallback(() => {
    const state = myTyping.current
    clearTimeout(state.stop)
    if (!state.active) return
    state.active = false
    sendTyping(false)
  }, [sendTyping])

  function noteTyping() {
    if (!contact || !conversation || conversation.status === "resolved") return
    const state = myTyping.current
    clearTimeout(state.stop)
    state.stop = setTimeout(stopTyping, 4000)
    if (!state.active || Date.now() - state.sentAt > 5000) {
      state.active = true
      state.sentAt = Date.now()
      sendTyping(true)
    }
  }

  /* ───────────── Files ───────────── */

  function addFiles(files: FileList | File[]) {
    const room = MAX_FILES - uploads.length
    for (const file of Array.from(files).slice(0, Math.max(room, 0))) {
      const id = localId()
      const preview = /^image\/(png|jpe?g|gif|webp)$/.test(file.type) ? URL.createObjectURL(file) : null
      if (file.size > MAX_FILE_BYTES) {
        setUploads((list) => [
          ...list,
          {
            localId: id,
            name: file.name,
            size: file.size,
            preview,
            error: "Too large (4 MB max)",
          },
        ])
        continue
      }
      setUploads((list) => [...list, { localId: id, name: file.name, size: file.size, preview }])
      const form = new FormData()
      form.set("visitorToken", visitorToken.current ?? "")
      form.set("file", file)
      widgetRequest<AttachmentDTO>(`${base}/files`, form)
        .then((attachment) => setUploads((list) => list.map((item) => (item.localId === id ? { ...item, attachment } : item))))
        .catch((error: Error) => setUploads((list) => list.map((item) => (item.localId === id ? { ...item, error: error.message } : item))))
    }
  }

  function removeUpload(id: string) {
    setUploads((list) => {
      const item = list.find((upload) => upload.localId === id)
      if (item?.preview) URL.revokeObjectURL(item.preview)
      return list.filter((upload) => upload.localId !== id)
    })
  }

  /* ───────────── Sending ───────────── */

  // "Only signed-in visitors can chat": guests can read the chat but not write.
  const signInRequired = Boolean(verification?.required && !verification.verified)
  const firstMessageInFlight = !contact && messages.some((message) => message.sending)
  const uploading = uploads.some((upload) => !upload.attachment && !upload.error)
  const readyUploads = uploads.filter((upload) => upload.attachment)
  const canSend = phase === "ready" && !signInRequired && !firstMessageInFlight && !uploading && Boolean(draft.trim() || readyUploads.length)

  async function send(retry?: ChatMessage) {
    if (phase !== "ready" || !look) return
    if (!retry && !canSend) return
    const body = retry ? retry.body : draft.trim()
    const attachments = retry ? retry.attachments : readyUploads.map((upload) => upload.attachment!)
    const fileIds = retry ? (retry.fileIds ?? []) : attachments.map((attachment) => attachment.id)
    if (!body && !fileIds.length) return

    const details: Identity = {}
    if (!contact) {
      const typedName = name.trim() || identity.current.name || ""
      const typedEmail = email.trim() || identity.current.email || ""
      if (look.preChat.enabled && !verification?.verified) {
        const errors: Record<string, string> = {}
        if (look.preChat.requireEmail && !typedEmail) errors.email = "Add your email so we can reply if you leave."
        else if (typedEmail && !EMAIL_PATTERN.test(typedEmail)) errors.email = "That email doesn't look right."
        setFieldErrors(errors)
        if (errors.email) {
          emailRef.current?.focus()
          return
        }
      }
      if (typedName) details.name = typedName
      if (typedEmail && EMAIL_PATTERN.test(typedEmail)) details.email = typedEmail
    }

    const id = retry?.localId ?? localId()
    const optimistic: ChatMessage = {
      id,
      localId: id,
      conversationId: conversation && conversation.status !== "resolved" ? conversation.id : null,
      type: "incoming",
      body,
      sender: null,
      attachments,
      status: "pending",
      createdAt: retry?.createdAt ?? new Date().toISOString(),
      sending: true,
      fileIds,
    }
    nearBottom.current = true
    setMessages((list) => (retry ? list.map((message) => (message.localId === id ? optimistic : message)) : [...list, optimistic]))
    if (!retry) {
      setDraft("")
      uploads.forEach((upload) => upload.preview && URL.revokeObjectURL(upload.preview))
      setUploads([])
    }
    stopTyping()

    try {
      const result = await widgetRequest<{
        conversation: { id: string }
        message: WidgetMessageDTO
      }>(`${base}/messages`, {
        visitorToken: visitorToken.current,
        body,
        fileIds,
        ...details,
        page: page.current,
      })
      const conversationId = result.conversation.id
      setConversation({ id: conversationId, status: "open" })
      setMessages((list) => {
        const confirmed: ChatMessage = { ...result.message, conversationId }
        if (list.some((message) => message.id === confirmed.id)) return list.filter((message) => message.localId !== id)
        return list.map((message) => (message.localId === id ? confirmed : message))
      })
      if (!contact) {
        setContact({ name: details.name ?? "", email: details.email ?? null })
        if (visitorToken.current) rememberVisitor(visitorToken.current, true)
        connect()
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "Couldn't send your message."
      setMessages((list) => list.map((message) => (message.localId === id ? { ...message, sending: false, error: text } : message)))
      if (error instanceof WidgetRequestError && error.fields?.email) setFieldErrors({ email: error.fields.email })
    }
  }

  function discard(message: ChatMessage) {
    setMessages((list) => list.filter((item) => item.localId !== message.localId))
  }

  const submitRating = useCallback(
    async (message: ChatMessage, rating: number, comment: string) => {
      const conversationId = message.conversationId ?? conversation?.id
      if (!conversationId || !visitorToken.current) throw new Error("We couldn't find this conversation.")
      await widgetRequest(`${base}/csat`, {
        visitorToken: visitorToken.current,
        conversationId,
        rating,
        comment,
      })
      setMessages((list) => list.map((item) => (item.id === message.id ? { ...item, csat: { rating, comment } } : item)))
    },
    [base, conversation?.id]
  )

  async function saveFollowUpEmail(event: React.FormEvent) {
    event.preventDefault()
    const value = followUp.value.trim()
    if (!EMAIL_PATTERN.test(value)) {
      setFollowUp((state) => ({
        ...state,
        error: "That email doesn't look right.",
      }))
      return
    }
    setFollowUp((state) => ({ ...state, saving: true, error: null }))
    try {
      await saveContact({ email: value })
      setFollowUp((state) => ({ ...state, saving: false, saved: true }))
    } catch (error) {
      setFollowUp((state) => ({
        ...state,
        saving: false,
        error: error instanceof Error ? error.message : "Couldn't save your email.",
      }))
    }
  }

  /* ───────────── Rendering ───────────── */

  const rows = useMemo(() => buildRows(messages), [messages])
  const hasHistory = messages.length > 0
  const resolved = conversation?.status === "resolved"
  const statusLine = !availability
    ? initialLook.subtitle
    : !availability.withinHours
      ? availability.opensAt
        ? `Back ${formatOpening(availability.opensAt)}`
        : "We'll reply as soon as we can"
      : REPLY_TIME_TEXT[look?.replyTime ?? "minutes"]
  // Signed-in visitors are already known to the website, so they aren't asked who they are.
  const showPreChat = phase === "ready" && look?.preChat.enabled && !contact && !verification?.verified && !signInRequired
  const showFollowUp =
    phase === "ready" &&
    Boolean(availability?.emailFollowUp) &&
    contact !== null &&
    !contact.email &&
    !followUp.dismissed &&
    !resolved &&
    messages.some((message) => message.type === "incoming" && !message.localId)
  const closeButton = embedded ? (
    <button
      type="button"
      onClick={() => postToHost({ type: "relaydesk:close" })}
      aria-label="Close chat"
      className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/10"
    >
      <IconX className="size-5" stroke={2} />
    </button>
  ) : null

  return (
    <div className={cn("fixed inset-0 flex justify-center bg-white text-zinc-900", mode === "standalone" && "sm:bg-zinc-100 sm:py-8")}>
      <div
        className={cn(
          "relative flex h-full w-full flex-col overflow-hidden bg-white",
          mode === "standalone" && "sm:h-[min(720px,100%)] sm:max-w-[420px] sm:rounded-2xl sm:shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
        )}
      >
        {hasHistory ? (
          <header className="flex shrink-0 items-center gap-3 px-4 py-3" style={{ background: color, color: onColor }}>
            <AvatarStack agents={availability?.agents ?? []} ring={color} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] leading-5 font-semibold">{workspaceName}</p>
              <p className="truncate text-[12px] leading-4 opacity-80">{statusLine}</p>
            </div>
            {closeButton}
          </header>
        ) : closeButton ? (
          <div className="absolute top-3.5 right-4 z-20" style={{ color: onColor }}>
            {closeButton}
          </div>
        ) : null}

        <div
          ref={listRef}
          onScroll={(event) => {
            const list = event.currentTarget
            nearBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80
          }}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {!hasHistory ? (
            // The big welcome header scrolls with the content, like a home screen.
            <header className="px-5 pt-4 pb-10" style={{ background: color, color: onColor }}>
              <p className="flex min-h-9 items-center pr-10 text-[15px] font-semibold">{workspaceName}</p>
              <h1 className="mt-5 text-[26px] leading-tight font-semibold tracking-tight">{look?.title ?? initialLook.title}</h1>
              <p className="mt-1.5 text-[15px] leading-snug opacity-85">{look?.subtitle ?? initialLook.subtitle}</p>
            </header>
          ) : null}

          {!hasHistory && phase === "ready" && availability ? (
            <div className="relative z-10 mx-4 -mt-6 flex items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <AvatarStack agents={availability.agents} ring="#ffffff" />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900">
                  <span className={cn("size-2 rounded-full", availability.online ? "bg-emerald-500" : "bg-zinc-300")} />
                  {availability.online ? "We're online" : availability.withinHours ? "Leave us a message" : "We're away right now"}
                </p>
                <p className="text-[12px] text-zinc-500">{statusLine}</p>
              </div>
            </div>
          ) : null}

          <div className="space-y-1 px-4 pt-4 pb-3" role="log" aria-live="polite" aria-relevant="additions">
            {phase === "connecting" ? (
              <div className="flex justify-center py-10 text-zinc-400">
                <IconLoader2 className="size-5 animate-spin" />
                <span className="sr-only">Loading chat</span>
              </div>
            ) : null}

            {phase === "failed" ? (
              <div className="mx-auto max-w-[280px] py-10 text-center">
                <IconAlertCircle className="mx-auto size-6 text-zinc-400" />
                <p className="mt-2 text-[14px] text-zinc-700">{problem ?? "The chat couldn't load."}</p>
                <button
                  type="button"
                  onClick={() => {
                    setPhase("connecting")
                    void loadSession()
                  }}
                  className="mt-3 rounded-full border border-zinc-200 px-4 py-1.5 text-[13px] font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  Try again
                </button>
              </div>
            ) : null}

            {phase === "ready" && look ? (
              <AgentRow name={workspaceName} avatarUrl={null} first last={!hasHistory || rows.length === 0}>
                <Bubble side="agent" first last>
                  <RichText text={look.welcome} />
                </Bubble>
              </AgentRow>
            ) : null}

            {phase === "ready" && hasHistory && availability && !availability.withinHours && !resolved ? (
              <div className="my-3 flex items-start gap-2.5 rounded-xl bg-zinc-50 px-3.5 py-3 text-[13px] text-zinc-600">
                <IconClock className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <p>
                  We&apos;re away right now. Leave a message and we&apos;ll get back to you
                  {availability.opensAt ? ` ${formatOpening(availability.opensAt)}` : " as soon as we can"}.
                </p>
              </div>
            ) : null}

            {showPreChat && look ? (
              <div className="my-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <p className="text-[13px] leading-relaxed text-zinc-600">{look.preChat.message}</p>
                <div className="mt-3 space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-zinc-700">Name</span>
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                      maxLength={80}
                      className="h-10 w-full rounded-lg border border-zinc-200 px-3 text-[14px] outline-none placeholder:text-zinc-400 focus:border-zinc-400 pointer-coarse:text-[16px]"
                      placeholder="Your name"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[12px] font-medium text-zinc-700">
                      Email
                      {look.preChat.requireEmail ? "" : <span className="font-normal text-zinc-400"> (optional)</span>}
                    </span>
                    <input
                      ref={emailRef}
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        if (fieldErrors.email) setFieldErrors({})
                      }}
                      autoComplete="email"
                      maxLength={200}
                      aria-invalid={Boolean(fieldErrors.email)}
                      className={cn(
                        "h-10 w-full rounded-lg border px-3 text-[14px] outline-none placeholder:text-zinc-400 pointer-coarse:text-[16px]",
                        fieldErrors.email ? "border-red-400 focus:border-red-500" : "border-zinc-200 focus:border-zinc-400"
                      )}
                      placeholder="you@example.com"
                    />
                    {fieldErrors.email ? <span className="mt-1 block text-[12px] text-red-600">{fieldErrors.email}</span> : null}
                  </label>
                </div>
              </div>
            ) : null}

            {rows.map((row) => {
              if (row.kind === "divider") {
                return (
                  <div key={row.key} className="flex items-center gap-3 py-3 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">
                    <span className="h-px flex-1 bg-zinc-100" />
                    {row.label}
                    <span className="h-px flex-1 bg-zinc-100" />
                  </div>
                )
              }
              const { message, first, last } = row
              if (message.csat) {
                return (
                  <div key={row.key} className="py-2">
                    <CsatCard message={message} color={color} textOnColor={onColor} onSubmit={(rating, comment) => submitRating(message, rating, comment)} />
                  </div>
                )
              }
              if (message.type === "outgoing") {
                const sender = message.sender?.name ?? workspaceName
                return (
                  <AgentRow key={row.key} name={sender} avatarUrl={message.sender?.avatarUrl ?? null} first={first} last={last} time={last ? message.createdAt : undefined}>
                    {message.body ? (
                      <Bubble side="agent" first={first} last={last}>
                        <RichText text={message.body} />
                      </Bubble>
                    ) : null}
                    <AttachmentList attachments={message.attachments} mine={false} />
                  </AgentRow>
                )
              }
              return (
                <div key={row.key} className={cn("flex flex-col items-end gap-1", first && "pt-2")}>
                  {message.body ? (
                    <Bubble side="visitor" first={first} last={last} color={color} textColor={onColor} dim={message.sending}>
                      <RichText text={message.body} mine />
                    </Bubble>
                  ) : null}
                  <AttachmentList attachments={message.attachments} mine />
                  {message.error ? (
                    <p className="flex items-center gap-1.5 px-1 text-[12px] text-red-600">
                      <IconAlertCircle className="size-3.5" />
                      {message.error}
                      <button type="button" onClick={() => void send(message)} className="font-semibold underline underline-offset-2">
                        Retry
                      </button>
                      <button type="button" onClick={() => discard(message)} className="text-zinc-500 underline underline-offset-2">
                        Remove
                      </button>
                    </p>
                  ) : last ? (
                    <p className="px-1 text-[11px] text-zinc-400">{message.sending ? "Sending…" : formatClock(message.createdAt)}</p>
                  ) : null}
                </div>
              )
            })}

            {agentTyping && !resolved ? (
              <AgentRow name={agentTyping} avatarUrl={null} first last>
                <Bubble side="agent" first last>
                  <TypingDots />
                  <span className="sr-only">{agentTyping} is typing</span>
                </Bubble>
              </AgentRow>
            ) : null}

            {resolved ? <p className="py-3 text-center text-[12px] text-balance text-zinc-400">This conversation has ended. Write to us any time to start a new one.</p> : null}

            {showFollowUp ? (
              <div className="mt-3 rounded-2xl border border-zinc-200 bg-white p-3.5">
                <div className="flex items-start gap-2.5">
                  <IconMail className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-zinc-900">Get replies by email</p>
                    <p className="text-[12px] leading-relaxed text-zinc-500">If you&apos;ve left when we answer, we&apos;ll send the reply to your inbox.</p>
                    <form onSubmit={saveFollowUpEmail} className="mt-2.5 flex gap-1.5">
                      <input
                        type="email"
                        value={followUp.value}
                        onChange={(event) =>
                          setFollowUp((state) => ({
                            ...state,
                            value: event.target.value,
                            error: null,
                          }))
                        }
                        placeholder="you@example.com"
                        autoComplete="email"
                        aria-label="Your email"
                        className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 px-3 text-[13px] outline-none placeholder:text-zinc-400 focus:border-zinc-400 pointer-coarse:text-[16px]"
                      />
                      <button
                        type="submit"
                        disabled={followUp.saving}
                        className="h-9 shrink-0 rounded-lg px-3.5 text-[13px] font-semibold disabled:opacity-60"
                        style={{ background: color, color: onColor }}
                      >
                        {followUp.saving ? <IconLoader2 className="size-4 animate-spin" /> : "Save"}
                      </button>
                    </form>
                    {followUp.error ? <p className="mt-1.5 text-[12px] text-red-600">{followUp.error}</p> : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFollowUp((state) => ({ ...state, dismissed: true }))}
                    aria-label="No thanks"
                    className="-mt-1 -mr-1 flex size-7 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
                  >
                    <IconX className="size-4" />
                  </button>
                </div>
              </div>
            ) : null}
            {followUp.saved && contact?.email ? (
              <p className="pt-2 text-center text-[12px] text-zinc-500">Thanks! We&apos;ll email {contact.email} if you&apos;ve left when we reply.</p>
            ) : null}
          </div>
        </div>

        <footer className="shrink-0 border-t border-zinc-100 bg-white px-3 pt-2.5 pb-2">
          {uploads.length ? (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {uploads.map((upload) => (
                <div
                  key={upload.localId}
                  className={cn(
                    "flex max-w-[180px] items-center gap-2 rounded-lg border py-1 pr-1 pl-1.5 text-[12px]",
                    upload.error ? "border-red-200 bg-red-50 text-red-700" : "border-zinc-200 bg-zinc-50 text-zinc-700"
                  )}
                  title={upload.error ?? upload.name}
                >
                  {upload.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
                    <img src={upload.preview} alt="" className="size-7 rounded object-cover" />
                  ) : (
                    <IconPaperclip className="size-4 shrink-0 text-zinc-400" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{upload.name}</span>
                    <span className="block text-[11px] opacity-70">{upload.error ?? (upload.attachment ? formatBytes(upload.size) : "Uploading…")}</span>
                  </span>
                  {!upload.attachment && !upload.error ? <IconLoader2 className="size-3.5 shrink-0 animate-spin text-zinc-400" /> : null}
                  <button
                    type="button"
                    onClick={() => removeUpload(upload.localId)}
                    aria-label={`Remove ${upload.name}`}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                  >
                    <IconX className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {signInRequired ? (
            <p className="rounded-2xl bg-zinc-50 px-4 py-3 text-center text-[13px] leading-snug text-zinc-600">Sign in to your account to chat with us.</p>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
              className="flex items-end gap-1 rounded-[22px] border border-zinc-200 bg-white py-1 pr-1 pl-3 transition-colors focus-within:border-zinc-400"
            >
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value)
                  if (event.target.value.trim()) noteTyping()
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    void send()
                  }
                }}
                onPaste={(event) => {
                  if (contact && event.clipboardData.files.length) {
                    event.preventDefault()
                    addFiles(event.clipboardData.files)
                  }
                }}
                onBlur={stopTyping}
                rows={1}
                maxLength={5000}
                disabled={phase !== "ready"}
                placeholder={resolved ? "Start a new conversation…" : contact ? "Write a reply…" : "Write your message…"}
                aria-label="Message"
                className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-2 text-[14px] leading-5 outline-none placeholder:text-zinc-400 disabled:opacity-50 pointer-coarse:text-[16px]"
              />
              {contact ? (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files) addFiles(event.target.files)
                      event.target.value = ""
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploads.length >= MAX_FILES}
                    aria-label="Attach a file"
                    title="Attach a file"
                    className="flex size-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40"
                  >
                    <IconPaperclip className="size-[18px]" />
                  </button>
                </>
              ) : null}
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Send"
                className="flex size-9 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-35"
                style={{ background: color, color: onColor }}
              >
                <IconArrowUp className="size-[18px]" stroke={2.25} />
              </button>
            </form>
          )}
          <p className="mt-1.5 text-center text-[11px] text-zinc-400">
            Powered by{" "}
            <a href="/" target="_blank" rel="noopener noreferrer" className="font-medium text-zinc-500 hover:text-zinc-700">
              RelayDesk
            </a>
          </p>
        </footer>
      </div>
    </div>
  )
}

function AgentRow({
  name,
  avatarUrl,
  first,
  last,
  time,
  children,
}: {
  name: string
  avatarUrl: string | null
  first: boolean
  last: boolean
  time?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("flex items-end gap-2", first && "pt-2")}>
      <div className="w-7 shrink-0">{last ? <Avatar name={name} src={avatarUrl} size={28} /> : null}</div>
      <div className="flex max-w-[80%] min-w-0 flex-col items-start gap-1">
        {first ? <span className="px-1 text-[12px] text-zinc-500">{name}</span> : null}
        {children}
        {time ? <span className="px-1 text-[11px] text-zinc-400">{formatClock(time)}</span> : null}
      </div>
    </div>
  )
}

function Bubble({
  side,
  first,
  last,
  color,
  textColor,
  dim,
  children,
}: {
  side: "agent" | "visitor"
  first: boolean
  last: boolean
  color?: string
  textColor?: string
  dim?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "max-w-full rounded-[18px] px-3.5 py-2 text-[14px] leading-[1.45]",
        side === "agent" ? cn("bg-zinc-100 text-zinc-900", !first && "rounded-tl-md", !last && "rounded-bl-md") : cn(!first && "rounded-tr-md", !last && "rounded-br-md"),
        dim && "opacity-70"
      )}
      style={side === "visitor" ? { background: color, color: textColor } : undefined}
    >
      {children}
    </div>
  )
}
