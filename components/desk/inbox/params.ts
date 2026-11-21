"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useMemo } from "react"

import { PRIORITIES, type Priority } from "@/lib/shared/types"
import type { ListFilters, ListSort, ListView, StatusFilter } from "@/lib/client/desk-data"

const VIEWS: ListView[] = ["mine", "unassigned", "all", "mentions"]
const STATUSES: StatusFilter[] = ["open", "pending", "snoozed", "resolved", "all"]
const SORTS: ListSort[] = ["newest", "oldest", "waiting", "priority"]

/** The inbox's state lives in the URL, so every view can be linked to and the back button works. */
export function useInboxParams() {
  const search = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const rawView = search.get("view")
  const rawQ = search.get("q")
  const rawStatus = search.get("status")
  const rawSort = search.get("sort")
  const rawPriority = search.get("priority")
  const inbox = search.get("inbox")
  const team = search.get("team")
  const label = search.get("label")
  const unread = search.get("unread")

  // Built from the individual values so it stays the same object when only ?c= changes.
  const filters = useMemo<ListFilters>(() => {
    const view = rawView as ListView
    const q = rawQ?.trim() || undefined
    const status = rawStatus as StatusFilter
    const sort = rawSort as ListSort
    const priority = rawPriority as Priority
    return {
      view: VIEWS.includes(view) ? view : "all",
      // Searches look at every status unless told otherwise.
      status: STATUSES.includes(status) ? status : q ? "all" : "open",
      inbox: inbox || undefined,
      team: team || undefined,
      label: label || undefined,
      q,
      unread: unread === "1" || undefined,
      priority: PRIORITIES.includes(priority) && priority !== "none" ? priority : undefined,
      sort: SORTS.includes(sort) ? sort : "newest",
    }
  }, [rawView, rawQ, rawStatus, rawSort, rawPriority, inbox, team, label, unread])

  const selectedNumber = Number(search.get("c")) || null
  const folderId = search.get("folder")

  const update = useCallback(
    (patch: Record<string, string | null | undefined>, mode: "push" | "replace" = "replace") => {
      const next = new URLSearchParams(search.toString())
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === "") next.delete(key)
        else next.set(key, value)
      }
      const text = next.toString()
      const url = `${pathname}${text ? `?${text}` : ""}`
      if (mode === "push") router.push(url, { scroll: false })
      else router.replace(url, { scroll: false })
    },
    [pathname, router, search]
  )

  return { filters, selectedNumber, folderId, update }
}

/** The URL parameters for these filters, leaving out defaults; the same shape a folder saves. */
export function filtersToParams(filters: ListFilters): Record<string, string> {
  const params: Record<string, string> = {}
  if (filters.view !== "all") params.view = filters.view
  if (filters.status !== (filters.q ? "all" : "open")) params.status = filters.status
  if (filters.inbox) params.inbox = filters.inbox
  if (filters.team) params.team = filters.team
  if (filters.label) params.label = filters.label
  if (filters.q) params.q = filters.q
  if (filters.unread) params.unread = "1"
  if (filters.priority) params.priority = filters.priority
  if (filters.sort !== "newest") params.sort = filters.sort
  return params
}

export const sameParams = (a: Record<string, string>, b: Record<string, string>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((key) => a[key] === b[key])
}

export const folderHref = (folder: { id: string; filters: Record<string, string> }) => `/inbox?${new URLSearchParams({ folder: folder.id, ...folder.filters })}`
