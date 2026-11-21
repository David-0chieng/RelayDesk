"use client"

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import type { AgentDTO, BootstrapDTO, ContactDTO, ContactDetailDTO, ConversationListItemDTO, MessageDTO, NotificationDTO } from "@/lib/shared/dto"
import { api } from "@/lib/client/api"
import { applyContact, applyConversation, applyMessage, keys, useBootstrap } from "@/lib/client/desk-data"
import { presence } from "@/lib/client/presence"
import { ToastProvider } from "@/lib/client/toast"
import { TooltipProvider } from "@/components/ui/tooltip"

/* ───────────── Which conversation is on screen (for sounds and read receipts) ───────────── */

let openConversationId: string | null = null
export const setOpenConversation = (id: string | null) => {
  openConversationId = id
}

/* ───────────── Connection state ───────────── */

type ConnectionState = "connecting" | "live" | "reconnecting"
let connection: ConnectionState = "connecting"
const connectionListeners = new Set<() => void>()
function setConnection(next: ConnectionState) {
  if (connection === next) return
  connection = next
  connectionListeners.forEach((listener) => listener())
}
export function useConnectionState() {
  return useSyncExternalStore(
    (listener) => {
      connectionListeners.add(listener)
      return () => connectionListeners.delete(listener)
    },
    () => connection,
    () => "connecting" as ConnectionState
  )
}

/* ───────────── A soft two-note chime, synthesized so there's no audio file to load ───────────── */

let audio: AudioContext | null = null
function unlockAudio() {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return
  audio ??= new Context()
  if (audio.state === "suspended") void audio.resume()
}
export function playChime() {
  if (!audio || audio.state !== "running") return
  const now = audio.currentTime
  for (const [frequency, delay] of [
    [880, 0],
    [1318.5, 0.11],
  ] as const) {
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = "sine"
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, now + delay)
    gain.gain.exponentialRampToValueAtTime(0.12, now + delay + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.5)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(now + delay)
    oscillator.stop(now + delay + 0.55)
  }
}

/* ───────────── Provider ───────────── */

export function DeskProvider({ bootstrap, children }: { bootstrap: BootstrapDTO; children: React.ReactNode }) {
  const [client] = useState(() => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
    })
    queryClient.setQueryData(keys.bootstrap, bootstrap)
    return queryClient
  })

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <TooltipProvider delay={300}>
          <RealtimeBridge />
          <TitleBadge />
          {children}
        </TooltipProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}

const STREAM_EVENTS = [
  "conversation.created",
  "conversation.updated",
  "message.created",
  "message.updated",
  "presence.conversation",
  "presence.contact",
  "notification.created",
  "agent.updated",
  "contact.updated",
  "contact.merged",
  "contact.deleted",
  "contact.note",
  "contact.note.deleted",
  "workspace.updated",
] as const

function RealtimeBridge() {
  const client = useQueryClient()
  const router = useRouter()
  const bootstrap = useBootstrap()
  const meId = bootstrap.me.id
  const startId = useRef(bootstrap.lastEventId)
  const routerRef = useRef(router)

  useEffect(() => {
    routerRef.current = router
  }, [router])

  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener("pointerdown", unlock, { once: true })
    window.addEventListener("keydown", unlock, { once: true })
    return () => {
      window.removeEventListener("pointerdown", unlock)
      window.removeEventListener("keydown", unlock)
    }
  }, [])

  useEffect(() => {
    let source: EventSource | null = null
    let lastId = startId.current
    let retry = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let countsTimer: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    const refreshCounts = () => {
      clearTimeout(countsTimer)
      countsTimer = setTimeout(() => {
        void client.invalidateQueries({ queryKey: keys.counts })
        void client.invalidateQueries({ queryKey: ["status-counts"] })
      }, 700)
    }

    const prefs = () => client.getQueryData<BootstrapDTO>(keys.bootstrap)?.me.notificationPrefs

    function notify(notification: NotificationDTO) {
      client.setQueryData<NotificationDTO[]>(keys.notifications, (old) => (old ? [notification, ...old.filter((item) => item.id !== notification.id)] : old))
      client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) => (old ? { ...old, unreadNotifications: old.unreadNotifications + 1 } : old))
      const settings = prefs()
      const onScreen = document.visibilityState === "visible" && openConversationId === notification.conversationId
      if (settings?.sound && !onScreen) playChime()
      if (settings?.desktop && document.visibilityState !== "visible" && "Notification" in window && Notification.permission === "granted") {
        const shown = new Notification(notification.title, { body: notification.body, tag: notification.id })
        shown.onclick = () => {
          window.focus()
          if (notification.conversationNumber) routerRef.current.push(`/inbox?c=${notification.conversationNumber}`)
          shown.close()
        }
      }
    }

    function handle(type: (typeof STREAM_EVENTS)[number], data: Record<string, unknown>) {
      switch (type) {
        case "conversation.created":
        case "conversation.updated":
          applyConversation(client, data as unknown as ConversationListItemDTO, meId)
          if (type === "conversation.created") {
            client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) => (old && !old.hasConversations ? { ...old, hasConversations: true } : old))
          }
          refreshCounts()
          break
        case "message.created":
        case "message.updated": {
          const message = data as unknown as MessageDTO
          applyMessage(client, message)
          if (type === "message.created" && message.type === "incoming") {
            presence.contactSent(message.conversationId)
            // A new customer message can reopen a WhatsApp/Messenger reply window.
            void client.invalidateQueries({ queryKey: keys.conversation(message.conversationId) })
          }
          break
        }
        case "presence.conversation":
          if (data.userId !== meId) {
            presence.agent(String(data.conversationId), {
              userId: String(data.userId),
              name: String(data.name),
              state: data.state as "viewing" | "typing" | "idle",
              note: Boolean(data.note),
              at: Number(data.at),
            })
          }
          break
        case "presence.contact":
          presence.contact(String(data.conversationId), Boolean(data.typing))
          break
        case "notification.created":
          notify(data as unknown as NotificationDTO)
          break
        case "agent.updated": {
          const agent = data as unknown as AgentDTO
          client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) =>
            old
              ? {
                  ...old,
                  agents: old.agents.map((entry) => (entry.id === agent.id ? agent : entry)),
                  me: old.me.id === agent.id ? { ...old.me, ...agent } : old.me,
                }
              : old
          )
          break
        }
        case "contact.updated":
          applyContact(client, data as unknown as ContactDTO)
          break
        case "contact.merged":
        case "contact.deleted":
          void client.invalidateQueries({ queryKey: ["contact"] })
          void client.invalidateQueries({ queryKey: ["conversations"] })
          void client.invalidateQueries({ queryKey: ["contacts"] })
          break
        case "contact.note":
          client.setQueryData<ContactDetailDTO>(keys.contact(String(data.contactId)), (old) => {
            const note = data.note as ContactDetailDTO["notes"][number]
            return old && !old.notes.some((entry) => entry.id === note.id) ? { ...old, notes: [note, ...old.notes] } : old
          })
          break
        case "contact.note.deleted":
          client.setQueryData<ContactDetailDTO>(keys.contact(String(data.contactId)), (old) =>
            old ? { ...old, notes: old.notes.filter((note) => note.id !== data.noteId) } : old
          )
          break
        case "workspace.updated":
          void client.invalidateQueries({ queryKey: keys.bootstrap })
          break
      }
    }

    async function resync() {
      try {
        const fresh = await api.get<BootstrapDTO>("/api/app/bootstrap")
        client.setQueryData(keys.bootstrap, fresh)
        lastId = fresh.lastEventId
        // Anything could have changed while we were away.
        void client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "bootstrap" })
      } catch {
        // Offline still; try again shortly.
      }
    }

    function connect() {
      if (stopped) return
      source = new EventSource(`/api/app/realtime?after=${lastId}`)
      for (const type of STREAM_EVENTS) {
        source.addEventListener(type, (event) => {
          const message = event as MessageEvent<string>
          const id = Number(message.lastEventId)
          if (Number.isFinite(id) && id > lastId) lastId = id
          try {
            handle(type, JSON.parse(message.data))
          } catch (error) {
            console.error("[realtime]", type, error)
          }
        })
      }
      source.onopen = () => {
        retry = 0
        setConnection("live")
      }
      source.onerror = () => {
        setConnection("reconnecting")
        // CONNECTING means the browser retries by itself (with Last-Event-ID); CLOSED means it gave up.
        if (source?.readyState !== EventSource.CLOSED) return
        source.close()
        const delay = Math.min(30_000, 1000 * 2 ** retry++)
        timer = setTimeout(async () => {
          await resync()
          connect()
        }, delay)
      }
    }

    connect()
    return () => {
      stopped = true
      source?.close()
      clearTimeout(timer)
      clearTimeout(countsTimer)
    }
  }, [client, meId])

  return null
}

/** "(3) Inbox · RelayDesk" while notifications are waiting. */
function TitleBadge() {
  const { unreadNotifications } = useBootstrap()
  const pathname = usePathname()
  useEffect(() => {
    // Next sets the page title on navigation; put the count back once it has.
    const frame = requestAnimationFrame(() => {
      const base = document.title.replace(/^\(\d+\+?\)\s/, "")
      document.title = unreadNotifications > 0 ? `(${unreadNotifications > 99 ? "99+" : unreadNotifications}) ${base}` : base
    })
    return () => cancelAnimationFrame(frame)
  }, [unreadNotifications, pathname])
  return null
}

/** Keeps the conversation the agent is reading marked as read as new messages arrive. */
export function useMarkReadWhileOpen(conversationId: string | null, unreadCount: number) {
  useEffect(() => {
    setOpenConversation(conversationId)
    return () => setOpenConversation(null)
  }, [conversationId])
  useEffect(() => {
    if (!conversationId || unreadCount === 0) return
    // Only while the tab is in front; coming back to it counts as reading.
    const markRead = () => {
      if (document.visibilityState === "visible") void api.post(`/api/app/conversations/${conversationId}/read`).catch(() => {})
    }
    const timer = setTimeout(markRead, 400)
    document.addEventListener("visibilitychange", markRead)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", markRead)
    }
  }, [conversationId, unreadCount])
}
