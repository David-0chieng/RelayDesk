"use client"

import { useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query"
import { useMemo } from "react"

import type {
  BootstrapDTO,
  ContactDTO,
  ContactDetailDTO,
  ConversationDTO,
  ConversationListItemDTO,
  FolderCounts,
  MessageDTO,
  NotificationDTO,
  Page,
} from "@/lib/shared/dto"
import type { ConversationStatus, Priority } from "@/lib/shared/types"

import { api, query } from "./api"

export type ListView = "mine" | "unassigned" | "all" | "mentions"
export type StatusFilter = ConversationStatus | "all"
export type ListSort = "newest" | "oldest" | "waiting" | "priority"

export interface ListFilters {
  view: ListView
  status: StatusFilter
  inbox?: string
  team?: string
  label?: string
  q?: string
  unread?: boolean
  priority?: Priority
  sort: ListSort
}

export type StatusCounts = Record<ConversationStatus | "all", number>
export type MessagePage = { items: MessageDTO[]; hasMore: boolean }

export const keys = {
  bootstrap: ["bootstrap"] as const,
  counts: ["counts"] as const,
  conversations: (filters: ListFilters) => ["conversations", filters] as const,
  statusCounts: (filters: Omit<ListFilters, "status" | "sort">) => ["status-counts", filters] as const,
  conversation: (id: string) => ["conversation", id] as const,
  messages: (id: string) => ["messages", id] as const,
  notifications: ["notifications"] as const,
  contact: (id: string) => ["contact", id] as const,
}

const PAGE_SIZE = 25

/* ───────────── Bootstrap ───────────── */

export function useBootstrap() {
  const { data } = useQuery({
    queryKey: keys.bootstrap,
    queryFn: () => api.get<BootstrapDTO>("/api/app/bootstrap"),
    staleTime: Infinity,
  })
  // Seeded by the server layout, so it's always there.
  return data!
}

/** Bootstrap plus lookups by id, for rendering names, colours and channels. */
export function useDesk() {
  const data = useBootstrap()
  return useMemo(
    () => ({
      ...data,
      isAdmin: data.me.role === "admin",
      agentsById: new Map(data.agents.map((agent) => [agent.id, agent])),
      inboxesById: new Map(data.inboxes.map((inbox) => [inbox.id, inbox])),
      labelsById: new Map(data.labels.map((label) => [label.id, label])),
      teamsById: new Map(data.teams.map((team) => [team.id, team])),
    }),
    [data]
  )
}

export function useFolderCounts() {
  const bootstrap = useBootstrap()
  const { data } = useQuery({
    queryKey: keys.counts,
    queryFn: () => api.get<FolderCounts>("/api/app/counts"),
    initialData: bootstrap.counts,
    staleTime: 60_000,
  })
  return data
}

/* ───────────── Conversations ───────────── */

export function useConversationList(filters: ListFilters) {
  return useInfiniteQuery({
    queryKey: keys.conversations(filters),
    queryFn: ({ pageParam }) =>
      api.get<Page<ConversationListItemDTO>>(`/api/app/conversations${query({ ...filters, page: pageParam, pageSize: PAGE_SIZE })}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  })
}

export function useStatusCounts(filters: ListFilters) {
  const folder = {
    view: filters.view,
    inbox: filters.inbox,
    team: filters.team,
    label: filters.label,
    q: filters.q,
    unread: filters.unread,
    priority: filters.priority,
  }
  return useQuery({
    queryKey: keys.statusCounts(folder),
    queryFn: () => api.get<StatusCounts>(`/api/app/conversations/status-counts${query(folder)}`),
    staleTime: 15_000,
  })
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: keys.conversation(id ?? "none"),
    queryFn: () => api.get<ConversationDTO>(`/api/app/conversations/${id}`),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

export function useMessages(conversationId: string | null) {
  return useInfiniteQuery({
    queryKey: keys.messages(conversationId ?? "none"),
    queryFn: ({ pageParam }) =>
      api.get<MessagePage>(`/api/app/conversations/${conversationId}/messages${query({ before: pageParam, limit: 50 })}`),
    initialPageParam: null as string | null,
    // Pages go back in time: the next page is everything before the oldest message we have.
    getNextPageParam: (last) => (last.hasMore && last.items.length ? last.items[0].id : undefined),
    enabled: Boolean(conversationId),
    staleTime: 60_000,
  })
}

/** Oldest first, as the thread shows them. */
export function flattenMessages(data: InfiniteData<MessagePage> | undefined) {
  if (!data) return []
  const seen = new Set<string>()
  const result: MessageDTO[] = []
  for (const page of [...data.pages].reverse()) {
    for (const message of page.items) {
      if (seen.has(message.id)) continue
      seen.add(message.id)
      result.push(message)
    }
  }
  return result
}

export function useNotifications() {
  return useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.get<NotificationDTO[]>("/api/app/notifications"),
    staleTime: 5 * 60_000,
  })
}

export function useContactDetail(contactId: string | null) {
  return useQuery({
    queryKey: keys.contact(contactId ?? "none"),
    queryFn: () => api.get<ContactDetailDTO>(`/api/app/contacts/${contactId}`),
    enabled: Boolean(contactId),
    staleTime: 60_000,
  })
}

/* ───────────── Keeping caches in step with live events ───────────── */

const PRIORITY_RANK: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 }

function compare(sort: ListSort) {
  const newest = (a: ConversationListItemDTO, b: ConversationListItemDTO) => b.lastMessageAt.localeCompare(a.lastMessageAt)
  if (sort === "oldest") return (a: ConversationListItemDTO, b: ConversationListItemDTO) => a.lastMessageAt.localeCompare(b.lastMessageAt)
  if (sort === "waiting") {
    return (a: ConversationListItemDTO, b: ConversationListItemDTO) => {
      if (a.waitingSince && b.waitingSince) return a.waitingSince.localeCompare(b.waitingSince) || newest(a, b)
      if (a.waitingSince) return -1
      if (b.waitingSince) return 1
      return newest(a, b)
    }
  }
  if (sort === "priority") return (a: ConversationListItemDTO, b: ConversationListItemDTO) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || newest(a, b)
  return newest
}

/** Whether a conversation belongs in a list, or "unknown" when only the server can tell. */
function belongs(item: ConversationListItemDTO, filters: ListFilters, meId: string): boolean | "unknown" {
  if (filters.q || filters.view === "mentions") return "unknown"
  if (filters.status !== "all" && item.status !== filters.status) return false
  if (filters.view === "mine" && item.assigneeId !== meId) return false
  if (filters.view === "unassigned" && item.assigneeId) return false
  if (filters.inbox && item.inboxId !== filters.inbox) return false
  if (filters.team && item.teamId !== filters.team) return false
  if (filters.label && !item.labelIds.includes(filters.label)) return false
  if (filters.unread && item.unreadCount === 0) return false
  if (filters.priority && item.priority !== filters.priority) return false
  return true
}

/** Puts a changed conversation where it belongs in every loaded list (or takes it out). */
export function applyConversation(client: QueryClient, item: ConversationListItemDTO, meId: string) {
  for (const [key, data] of client.getQueriesData<InfiniteData<Page<ConversationListItemDTO>>>({ queryKey: ["conversations"] })) {
    if (!data) continue
    const filters = key[1] as ListFilters
    const decision = belongs(item, filters, meId)
    if (decision === "unknown") {
      void client.invalidateQueries({ queryKey: key, exact: true })
      continue
    }
    const all = data.pages.flatMap((page) => page.items)
    const had = all.some((entry) => entry.id === item.id)
    if (!decision && !had) continue
    const rest = all.filter((entry) => entry.id !== item.id)
    const next = decision ? [...rest, item].sort(compare(filters.sort)) : rest
    const delta = (decision ? 1 : 0) - (had ? 1 : 0)
    const sizes = data.pages.map((page) => page.items.length)
    sizes[0] = Math.max(0, sizes[0] + delta)
    let offset = 0
    const pages = data.pages.map((page, index) => {
      const items = index === data.pages.length - 1 ? next.slice(offset) : next.slice(offset, offset + sizes[index])
      offset += sizes[index]
      return { ...page, items, total: Math.max(0, page.total + delta) }
    })
    client.setQueryData(key, { ...data, pages })
  }
  client.setQueryData<ConversationDTO>(keys.conversation(item.id), (old) => (old ? { ...old, ...item } : old))
}

export function applyMessage(client: QueryClient, message: MessageDTO) {
  client.setQueryData<InfiniteData<MessagePage>>(keys.messages(message.conversationId), (old) => {
    if (!old) return old
    let found = false
    const pages = old.pages.map((page) => {
      const index = page.items.findIndex((entry) => entry.id === message.id)
      if (index === -1) return page
      found = true
      const items = page.items.slice()
      items[index] = message
      return { ...page, items }
    })
    if (found) return { ...old, pages }
    // Replace our own optimistic copy if the live event beat the send request.
    const first = pages[0]
    const pendingIndex = first.items.findIndex(
      (entry) => entry.id.startsWith("temp-") && entry.type === message.type && entry.body === message.body && entry.sender?.id === message.sender?.id
    )
    const items = first.items.slice()
    if (pendingIndex >= 0) items.splice(pendingIndex, 1)
    items.push(message)
    items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    return { ...old, pages: [{ ...first, items }, ...pages.slice(1)] }
  })
}

/** A contact's name or email changed: refresh it everywhere it's shown. */
export function applyContact(client: QueryClient, contact: ContactDTO) {
  const pick = { id: contact.id, name: contact.name, email: contact.email, phone: contact.phone, avatarUrl: contact.avatarUrl }
  for (const [key, data] of client.getQueriesData<InfiniteData<Page<ConversationListItemDTO>>>({ queryKey: ["conversations"] })) {
    if (!data || !data.pages.some((page) => page.items.some((item) => item.contact.id === contact.id))) continue
    client.setQueryData(key, {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (item.contact.id === contact.id ? { ...item, contact: pick } : item)),
      })),
    })
  }
  for (const [key, data] of client.getQueriesData<ConversationDTO>({ queryKey: ["conversation"] })) {
    if (data?.contact.id === contact.id) client.setQueryData(key, { ...data, contact: pick })
  }
  client.setQueryData<ContactDetailDTO>(keys.contact(contact.id), (old) => (old ? { ...old, contact } : old))
}
