"use client"

import { useSyncExternalStore } from "react"

/** Teammates looking at or typing in a conversation, and whether the customer is typing. */
export interface ConversationPresence {
  agents: { userId: string; name: string; state: "viewing" | "typing"; note: boolean; at: number }[]
  contactTyping: boolean
}

const EMPTY: ConversationPresence = { agents: [], contactTyping: false }
// Typing pings repeat every few seconds and viewing pings every ~15s; anything older has gone.
const TYPING_TTL = 7_000
const VIEWING_TTL = 40_000

class PresenceStore {
  private agents = new Map<string, Map<string, ConversationPresence["agents"][number]>>()
  private contactTypingAt = new Map<string, number>()
  private snapshots = new Map<string, ConversationPresence>()
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setInterval> | null = null

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    this.timer ??= setInterval(() => this.expire(), 2_000)
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size && this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    }
  }

  get(conversationId: string) {
    return this.snapshots.get(conversationId) ?? EMPTY
  }

  agent(conversationId: string, entry: { userId: string; name: string; state: "viewing" | "typing" | "idle"; note: boolean; at: number }) {
    const people = this.agents.get(conversationId) ?? new Map()
    if (entry.state === "idle") people.delete(entry.userId)
    else people.set(entry.userId, { ...entry, state: entry.state, at: Date.now() })
    this.agents.set(conversationId, people)
    this.rebuild(conversationId)
  }

  contact(conversationId: string, typing: boolean) {
    if (typing) this.contactTypingAt.set(conversationId, Date.now())
    else this.contactTypingAt.delete(conversationId)
    this.rebuild(conversationId)
  }

  /** A new message from the customer means they've stopped typing. */
  contactSent(conversationId: string) {
    if (this.contactTypingAt.delete(conversationId)) this.rebuild(conversationId)
  }

  private expire() {
    const now = Date.now()
    for (const [conversationId, people] of this.agents) {
      let changed = false
      for (const [userId, entry] of people) {
        if (now - entry.at > (entry.state === "typing" ? TYPING_TTL : VIEWING_TTL)) {
          if (entry.state === "typing") people.set(userId, { ...entry, state: "viewing" })
          else people.delete(userId)
          changed = true
        }
      }
      if (changed) this.rebuild(conversationId)
    }
    for (const [conversationId, at] of this.contactTypingAt) {
      if (now - at > TYPING_TTL) {
        this.contactTypingAt.delete(conversationId)
        this.rebuild(conversationId)
      }
    }
  }

  private rebuild(conversationId: string) {
    const agents = [...(this.agents.get(conversationId)?.values() ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    this.snapshots.set(conversationId, { agents, contactTyping: this.contactTypingAt.has(conversationId) })
    this.listeners.forEach((listener) => listener())
  }
}

export const presence = new PresenceStore()

export function usePresence(conversationId: string | null) {
  return useSyncExternalStore(
    presence.subscribe,
    () => (conversationId ? presence.get(conversationId) : EMPTY),
    () => EMPTY
  )
}
