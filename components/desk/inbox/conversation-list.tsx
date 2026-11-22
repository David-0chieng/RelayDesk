"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  IconArrowsSort,
  IconBellOff,
  IconBolt,
  IconCheck,
  IconChevronDown,
  IconCircleCheck,
  IconClockPause,
  IconDeviceFloppy,
  IconFilter,
  IconFilterOff,
  IconFlag3,
  IconFolder,
  IconFolderPlus,
  IconInbox,
  IconLoader2,
  IconPencil,
  IconRotateClockwise,
  IconSearchOff,
  IconTag,
  IconTrash,
  IconUserPlus,
  IconUsersGroup,
  IconX,
} from "@tabler/icons-react"

import type { ConversationListItemDTO, FolderDTO } from "@/lib/shared/dto"
import { PRIORITIES, type Priority } from "@/lib/shared/types"
import { api, errorMessage } from "@/lib/client/api"
import { keys, useConversationList, useDesk, useStatusCounts, type ListFilters, type ListSort, type StatusFilter } from "@/lib/client/desk-data"
import { formatListTime, formatUpcoming, PRIORITY_NAMES } from "@/lib/client/format"
import { useToast } from "@/lib/client/toast"
import { snoozeOptions, useConversationActions } from "@/components/desk/inbox/actions"
import { useRunMacro } from "@/components/desk/inbox/macros"
import { filtersToParams, sameParams } from "@/components/desk/inbox/params"
import { AgentAvatar, ChannelIcon, ContactAvatar, LabelChip, PriorityIcon, SlaChip, StatusPill, UnreadBadge, useNow } from "@/components/desk/parts"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "open", label: "Open" },
  { value: "pending", label: "Pending" },
  { value: "snoozed", label: "Snoozed" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All" },
]

const SORT_LABELS: Record<ListSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  waiting: "Waiting longest",
  priority: "Priority",
}

const outlineButton =
  "inline-flex h-[38px] items-center justify-center rounded-[10px] border border-desk-line bg-desk-surface text-desk-ink outline-none transition-colors hover:bg-desk-subtle focus-visible:ring-3 focus-visible:ring-brand-400/40"

export function useListTitle(filters: ListFilters, folderId?: string | null) {
  const desk = useDesk()
  const folder = folderId ? desk.folders.find((item) => item.id === folderId) : undefined
  if (folder) return folder.name
  if (filters.q) return `Results for “${filters.q}”`
  if (filters.inbox) return desk.inboxesById.get(filters.inbox)?.name ?? "Inbox"
  if (filters.team) return desk.teamsById.get(filters.team)?.name ?? "Team"
  if (filters.label) return desk.labelsById.get(filters.label)?.name ?? "Label"
  return { mine: "Mine", unassigned: "Unassigned", all: "All conversations", mentions: "Mentions" }[filters.view]
}

export function ConversationList({
  filters,
  folderId,
  selectedId,
  onSelect,
  onChange,
  onItems,
  className,
}: {
  filters: ListFilters
  /** The saved folder being shown, if any (?folder= in the URL). */
  folderId?: string | null
  selectedId: string | null
  onSelect: (conversation: ConversationListItemDTO) => void
  onChange: (patch: Record<string, string | null>) => void
  /** The rows currently loaded, for keyboard navigation. */
  onItems?: (items: ConversationListItemDTO[]) => void
  className?: string
}) {
  const desk = useDesk()
  const title = useListTitle(filters, folderId)
  const folder = folderId ? desk.folders.find((item) => item.id === folderId) : undefined
  const folderEdited = folder ? !sameParams(folder.filters, filtersToParams(filters)) : false
  const [folderDialog, setFolderDialog] = useState<null | "create" | "rename" | "delete">(null)
  const list = useConversationList(filters)
  const counts = useStatusCounts(filters)
  const actions = useConversationActions()
  const runMacro = useRunMacro()
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const filterKey = JSON.stringify(filters)
  const [checkedFor, setCheckedFor] = useState(filterKey)
  // A different list starts with nothing selected.
  if (checkedFor !== filterKey) {
    setCheckedFor(filterKey)
    if (checked.size) setChecked(new Set())
  }
  const sentinel = useRef<HTMLDivElement>(null)

  const items = useMemo(() => {
    const seen = new Set<string>()
    return (list.data?.pages ?? []).flatMap((page) => page.items).filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))
  }, [list.data])
  const total = list.data?.pages[0]?.total ?? 0

  useEffect(() => {
    onItems?.(items)
  }, [items, onItems])

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list
  useEffect(() => {
    const element = sentinel.current
    if (!element || !hasNextPage) return
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !isFetchingNextPage) void fetchNextPage()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length])

  const toggle = (id: string) =>
    setChecked((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selecting = checked.size > 0
  const ids = [...checked]
  const done = () => setChecked(new Set())

  return (
    <section
      aria-label="Conversations"
      className={cn("@container flex min-h-0 flex-col rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]", className)}
    >
      {folderDialog ? (
        <FolderDialog mode={folderDialog} folder={folder} filters={filters} suggestedName={title} onClose={() => setFolderDialog(null)} onCreated={(created) => onChange({ folder: created.id })} />
      ) : null}
      <header className="shrink-0 px-4 pt-[13px] pb-[13px] @max-[24rem]:px-3">
        {selecting ? (
          <div className="flex h-[38px] items-center gap-1.5">
            <button type="button" onClick={done} aria-label="Clear selection" className="inline-flex size-8 items-center justify-center rounded-lg text-desk-ink-2 hover:bg-desk-subtle">
              <IconX className="size-4" />
            </button>
            <span className="mr-auto text-[13px] font-semibold">{checked.size} selected</span>
            {filters.status === "resolved" ? (
              <BulkButton icon={<IconRotateClockwise />} label="Reopen" onClick={() => void actions.bulk(ids, { patch: { status: "open" } }, "Reopened {n} conversations").then(done)} />
            ) : (
              <BulkButton icon={<IconCircleCheck />} label="Resolve" onClick={() => void actions.bulk(ids, { patch: { status: "resolved" } }, "Resolved {n} conversations").then(done)} />
            )}
            <DropdownMenu>
              <DropdownMenuTrigger render={<BulkButton icon={<IconClockPause />} label="Snooze" />} />
              <DropdownMenuContent align="end" className="w-56">
                {snoozeOptions().map((option) => (
                  <DropdownMenuItem
                    key={option.label}
                    onClick={() => void actions.bulk(ids, { patch: { status: "snoozed", snoozedUntil: option.until?.toISOString() ?? null } }, "Snoozed {n} conversations").then(done)}
                  >
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger render={<BulkButton icon={<IconUserPlus />} label="Assign" />} />
              <DropdownMenuContent align="end" className="max-h-80 w-56">
                <DropdownMenuItem onClick={() => void actions.bulk(ids, { patch: { assigneeId: desk.me.id } }, "Assigned {n} conversations to you").then(done)}>
                  Assign to me
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {desk.agents
                  .filter((agent) => agent.id !== desk.me.id)
                  .map((agent) => (
                    <DropdownMenuItem key={agent.id} onClick={() => void actions.bulk(ids, { patch: { assigneeId: agent.id } }, `Assigned {n} conversations to ${agent.name}`).then(done)}>
                      <AgentAvatar agent={agent} size={20} />
                      {agent.name}
                    </DropdownMenuItem>
                  ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void actions.bulk(ids, { patch: { assigneeId: null } }, "Unassigned {n} conversations").then(done)}>Unassign</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {desk.macros.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<BulkButton icon={<IconBolt />} label="Run a macro" />} />
                <DropdownMenuContent align="end" className="max-h-80 w-64">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Run a macro on {checked.size === 1 ? "this conversation" : `these ${checked.size}`}</DropdownMenuLabel>
                    {desk.macros.map((macro) => (
                      <DropdownMenuItem key={macro.id} onClick={() => void runMacro(macro, ids).then((ok) => ok && done())}>
                        <IconBolt />
                        {macro.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {desk.labels.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<BulkButton icon={<IconTag />} label="Label" />} />
                <DropdownMenuContent align="end" className="max-h-80 w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Add a label</DropdownMenuLabel>
                    {desk.labels.map((label) => (
                      <DropdownMenuItem key={label.id} onClick={() => void actions.bulk(ids, { addLabelIds: [label.id] }, `Labelled {n} conversations “${label.name}”`).then(done)}>
                        <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                        {label.name}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <div className="mr-auto flex min-w-0 items-center gap-0.5">
              {folder ? <IconFolder className="mr-1 size-[18px] shrink-0 text-desk-ink-3" stroke={1.75} /> : null}
              <h1 className="truncate text-[18px] font-bold tracking-[-0.01em] text-desk-ink">{title}</h1>
              {folder ? <FolderMenu folder={folder} edited={folderEdited} filters={filters} onDialog={setFolderDialog} /> : null}
            </div>
            <FilterMenu filters={filters} onChange={onChange} onSaveFolder={() => setFolderDialog("create")} />
            <SortMenu sort={filters.sort} onChange={(sort) => onChange({ sort: sort === "newest" ? null : sort })} />
          </div>
        )}
        <div role="tablist" aria-label="Filter by status" className="mt-[9px] flex h-[34px] gap-1 rounded-[10px] bg-desk-subtle p-1">
          {TABS.map((tab) => {
            const active = filters.status === tab.value
            const count = counts.data?.[tab.value]
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ status: tab.value === "open" && !filters.q ? null : tab.value })}
                className={cn(
                  "min-w-0 flex-auto truncate rounded-[8px] px-1 text-[11.5px] font-medium whitespace-nowrap text-[#232941] transition-colors outline-none hover:text-desk-ink focus-visible:ring-2 focus-visible:ring-brand-400/50 @max-[24rem]:text-[11px] dark:text-desk-ink-2",
                  active && "bg-brand-300 font-bold text-[#140d05] shadow-[0_1px_2px_rgb(120_80_20/0.12)] hover:text-[#140d05] dark:bg-brand-400 dark:text-brand-950"
                )}
              >
                {tab.label}
                {count !== undefined ? <span className="tabular-nums @max-[26rem]:hidden"> ({count > 999 ? "999+" : count})</span> : null}
              </button>
            )
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1 [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]">
        {list.isLoading ? (
          <ListSkeleton />
        ) : list.isError ? (
          <div className="px-6 py-10 text-center text-[13px] text-desk-ink-3">
            Couldn&apos;t load conversations.{" "}
            <button type="button" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400" onClick={() => void list.refetch()}>
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyList filters={filters} onClear={() => onChange({ q: null, unread: null, priority: null, status: null })} />
        ) : (
          <ul className="flex flex-col gap-0.5">
            {items.map((conversation, index) => {
              const selected = conversation.id === selectedId
              const nextSelected = items[index + 1]?.id === selectedId
              return (
                <li key={conversation.id}>
                  <ConversationRow
                    conversation={conversation}
                    filters={filters}
                    selected={selected}
                    checked={checked.has(conversation.id)}
                    selecting={selecting}
                    divider={index < items.length - 1 && !selected && !nextSelected}
                    onSelect={() => onSelect(conversation)}
                    onToggle={() => toggle(conversation.id)}
                  />
                </li>
              )
            })}
          </ul>
        )}
        <div ref={sentinel} className="h-px" />
        {isFetchingNextPage ? (
          <div className="flex justify-center py-3 text-desk-ink-3">
            <IconLoader2 className="size-4 animate-spin" />
          </div>
        ) : null}
      </div>

      {items.length > 0 ? (
        <footer className="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-desk-line px-4 text-[11px] text-[#192134] dark:text-desk-ink-2">
          <span className="truncate">
            Showing {items.length} of {total} conversation{total === 1 ? "" : "s"}
          </span>
          {list.isFetching && !isFetchingNextPage ? <IconLoader2 className="size-3.5 animate-spin text-desk-ink-3" aria-label="Refreshing" /> : null}
        </footer>
      ) : null}
    </section>
  )
}

function BulkButton({ icon, label, ...props }: { icon: React.ReactNode; label: string } & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      title={label}
      {...props}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-desk-line px-2 text-[12px] font-medium text-desk-ink hover:bg-desk-subtle [&_svg]:size-4"
    >
      {icon}
      <span className="hidden @min-[26rem]:inline">{label}</span>
    </button>
  )
}

function ConversationRow({
  conversation,
  filters,
  selected,
  checked,
  selecting,
  divider,
  onSelect,
  onToggle,
}: {
  conversation: ConversationListItemDTO
  filters: ListFilters
  selected: boolean
  checked: boolean
  selecting: boolean
  divider: boolean
  onSelect: () => void
  onToggle: () => void
}) {
  const desk = useDesk()
  const now = useNow()
  const assignee = conversation.assigneeId ? desk.agentsById.get(conversation.assigneeId) : null
  const labels = conversation.labelIds.map((id) => desk.labelsById.get(id)).filter((label) => label !== undefined)
  const unread = conversation.unreadCount > 0
  const showSla = conversation.slaDueAt && conversation.status !== "resolved"
  const snoozedText = conversation.status === "snoozed" ? (conversation.snoozedUntil ? (now ? `Until ${formatUpcoming(conversation.snoozedUntil)}` : "Snoozed") : "Until they reply") : null
  const hasMeta = conversation.priority !== "none" || showSla || labels.length > 0 || snoozedText

  return (
    <div
      className={cn(
        "group relative flex w-full items-start rounded-[10px] py-3.5 pr-[18px] pl-[22px] text-left transition-colors focus-within:ring-2 focus-within:ring-brand-400/60",
        selected ? "border-l-[3px] border-brand-400 bg-brand-50 pl-[19px] dark:bg-brand-400/10" : checked ? "bg-desk-subtle" : "hover:bg-desk-subtle/80",
        divider && "after:absolute after:inset-x-3 after:-bottom-px after:h-px after:bg-desk-line/80"
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        aria-label={`Conversation with ${conversation.contact.name}, #${conversation.number}${unread ? `, ${conversation.unreadCount} unread` : ""}`}
        className="absolute inset-0 z-0 rounded-[10px] outline-none"
      />
      <span className="relative z-10 mt-0.5 size-9 shrink-0">
        <span className={cn("block transition-opacity", (selecting || checked) && "opacity-0", !selecting && "group-hover:opacity-0")}>
          <ContactAvatar contact={conversation.contact} size={36} channel={conversation.channel} />
        </span>
        <label
          className={cn(
            "absolute inset-0 flex cursor-pointer items-center justify-center rounded-full transition-opacity",
            selecting || checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          )}
        >
          <input type="checkbox" checked={checked} onChange={onToggle} aria-label={`Select #${conversation.number}`} className="peer sr-only" />
          <span
            className={cn(
              "flex size-[18px] items-center justify-center rounded-[5px] border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400/60",
              checked ? "border-brand-500 bg-brand-500 text-white" : "border-desk-ink-4 bg-desk-surface"
            )}
          >
            {checked ? <IconCheck className="size-3" stroke={3} /> : null}
          </span>
        </label>
      </span>

      <span className="pointer-events-none relative z-0 ml-4 min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn("truncate text-[14px] text-desk-ink", unread ? "font-bold" : "font-semibold")}>{conversation.contact.name}</span>
          {conversation.muted ? <IconBellOff className="size-3.5 shrink-0 text-desk-ink-4" aria-label="Muted" /> : null}
          <span className="ml-auto shrink-0 pl-2 text-[11.5px] text-[#68778b] tabular-nums dark:text-desk-ink-3">
            {now ? formatListTime(conversation.lastMessageAt) : ""}
          </span>
          <span className="flex w-3 shrink-0 justify-end">
            {unread ? <span className={cn("size-2 rounded-full", selected ? "bg-brand-500" : "bg-[#0b5cf2] dark:bg-blue-400")} aria-hidden /> : null}
          </span>
        </span>
        <span className="mt-[5px] flex items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-[12.5px]", unread ? "text-desk-ink" : selected ? "text-[#5b4a36] dark:text-desk-ink-2" : "text-desk-ink-2")}>
            {conversation.subject ? <span className="font-medium">{conversation.subject} · </span> : null}
            {conversation.lastMessagePreview || "No messages yet"}
          </span>
          {unread ? (
            <UnreadBadge count={conversation.unreadCount} />
          ) : filters.status === "all" ? (
            <StatusPill status={conversation.status} />
          ) : assignee && filters.view !== "mine" ? (
            <span title={`Assigned to ${assignee.name}`}>
              <AgentAvatar agent={assignee} size={20} />
            </span>
          ) : null}
        </span>
        {hasMeta ? (
          <span className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
            <PriorityIcon priority={conversation.priority} />
            {showSla ? <SlaChip dueAt={conversation.slaDueAt!} /> : null}
            {snoozedText ? <span className="text-[11px] font-medium text-[#6941c6] dark:text-violet-300">{snoozedText}</span> : null}
            {labels.slice(0, 2).map((label) => (
              <LabelChip key={label.id} label={label} size="sm" />
            ))}
            {labels.length > 2 ? <span className="text-[10.5px] text-desk-ink-3">+{labels.length - 2}</span> : null}
          </span>
        ) : null}
      </span>
    </div>
  )
}

function SortMenu({ sort, onChange }: { sort: ListSort; onChange: (sort: ListSort) => void }) {
  return (
    <DropdownMenu>
      {/* In a narrow list the label gives way to an icon, so the title has room. */}
      <DropdownMenuTrigger
        aria-label={`Sort: ${SORT_LABELS[sort]}`}
        title={`Sort: ${SORT_LABELS[sort]}`}
        className={cn(outlineButton, "shrink-0 gap-1.5 px-3 text-[12.5px] font-medium whitespace-nowrap @max-[25rem]:w-[40px] @max-[25rem]:px-0")}
      >
        <IconArrowsSort className="hidden size-[18px] @max-[25rem]:block" stroke={1.75} />
        <span className="@max-[25rem]:hidden">{SORT_LABELS[sort]}</span>
        <IconChevronDown className="size-3.5 text-desk-ink-2 @max-[25rem]:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuRadioGroup value={sort} onValueChange={(value) => onChange(value as ListSort)}>
          {(Object.keys(SORT_LABELS) as ListSort[]).map((option) => (
            <DropdownMenuRadioItem key={option} value={option} closeOnClick>
              {SORT_LABELS[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ASSIGNEE_OPTIONS: Array<{ value: ListFilters["view"]; label: string }> = [
  { value: "all", label: "Anyone" },
  { value: "mine", label: "Me" },
  { value: "unassigned", label: "Nobody (unassigned)" },
  { value: "mentions", label: "Mentions me" },
]

function FilterMenu({ filters, onChange, onSaveFolder }: { filters: ListFilters; onChange: (patch: Record<string, string | null>) => void; onSaveFolder: () => void }) {
  const desk = useDesk()
  const active = [filters.unread, filters.priority, filters.view !== "all", filters.inbox, filters.team, filters.label].filter(Boolean).length
  const pick = (key: string, options: Array<{ value: string; label: string; icon?: React.ReactNode }>, current: string | undefined, anyLabel: string, label: string, icon: React.ReactNode) => (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {icon}
        <span className="flex-1">{label}</span>
        {current ? <span className="max-w-24 truncate text-[12px] text-desk-ink-3">{options.find((option) => option.value === current)?.label}</span> : null}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
        <DropdownMenuRadioGroup value={current ?? "any"} onValueChange={(value) => onChange({ [key]: value === "any" ? null : String(value) })}>
          <DropdownMenuRadioItem value="any" closeOnClick>
            {anyLabel}
          </DropdownMenuRadioItem>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
              {option.icon}
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(outlineButton, "relative w-[40px]")} aria-label={active ? `Filters, ${active} active` : "Filters"}>
        <IconFilter className="size-[18px]" stroke={1.75} />
        {active > 0 ? <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand-500 ring-2 ring-desk-surface" /> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Show only</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked={Boolean(filters.unread)} onCheckedChange={(checked) => onChange({ unread: checked ? "1" : null })}>
            Unread
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <IconUserPlus />
            <span className="flex-1">Assigned to</span>
            {filters.view !== "all" ? <span className="max-w-24 truncate text-[12px] text-desk-ink-3">{ASSIGNEE_OPTIONS.find((option) => option.value === filters.view)?.label}</span> : null}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            <DropdownMenuRadioGroup value={filters.view} onValueChange={(value) => onChange({ view: value === "all" ? null : String(value) })}>
              {ASSIGNEE_OPTIONS.map((option) => (
                <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {desk.inboxes.length > 1 || filters.inbox
          ? pick("inbox", desk.inboxes.map((inbox) => ({ value: inbox.id, label: inbox.name, icon: <ChannelIcon channel={inbox.channel} className="size-4" /> })), filters.inbox, "Any inbox", "Inbox", <IconInbox />)
          : null}
        {desk.teams.length ? pick("team", desk.teams.map((team) => ({ value: team.id, label: team.name })), filters.team, "Any team", "Team", <IconUsersGroup />) : null}
        {desk.labels.length
          ? pick(
              "label",
              desk.labels.map((label) => ({ value: label.id, label: label.name, icon: <span className="mx-1 size-2 rounded-full" style={{ backgroundColor: label.color }} /> })),
              filters.label,
              "Any label",
              "Label",
              <IconTag />
            )
          : null}
        {pick(
          "priority",
          PRIORITIES.filter((priority) => priority !== "none")
            .slice()
            .reverse()
            .map((priority) => ({ value: priority, label: PRIORITY_NAMES[priority], icon: <PriorityIcon priority={priority as Priority} /> })),
          filters.priority,
          "Any priority",
          "Priority",
          <IconFlag3 />
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSaveFolder}>
          <IconFolderPlus />
          Save as folder…
        </DropdownMenuItem>
        <DropdownMenuItem disabled={active === 0} onClick={() => onChange({ unread: null, priority: null, view: null, inbox: null, team: null, label: null })}>
          <IconFilterOff />
          Clear filters
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Options for the open folder: save the current filters into it, rename it, delete it. */
function FolderMenu({ folder, edited, filters, onDialog }: { folder: FolderDTO; edited: boolean; filters: ListFilters; onDialog: (mode: "rename" | "delete") => void }) {
  const client = useQueryClient()
  const toast = useToast()
  const saveChanges = async () => {
    try {
      await api.patch(`/api/app/folders/${folder.id}`, { filters: filtersToParams(filters) })
      await client.invalidateQueries({ queryKey: keys.bootstrap })
      toast(`Saved the filters to “${folder.name}”`)
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    }
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Folder options" className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-desk-ink-3 outline-none hover:bg-desk-subtle hover:text-desk-ink focus-visible:ring-2 focus-visible:ring-brand-400/50">
          <IconChevronDown className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuItem disabled={!edited} onClick={() => void saveChanges()}>
            <IconDeviceFloppy />
            Save current filters to this folder
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onDialog("rename")}>
            <IconPencil />
            Rename folder
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => onDialog("delete")}>
            <IconTrash />
            Delete folder
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {edited ? (
        <button
          type="button"
          onClick={() => void saveChanges()}
          className="ml-1 shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold text-[#a8700f] hover:bg-brand-100 dark:text-brand-300 dark:hover:bg-brand-400/10"
          title="These filters differ from the folder's. Save them to the folder."
        >
          Save changes
        </button>
      ) : null}
    </>
  )
}

function FolderDialog({
  mode,
  folder,
  filters,
  suggestedName,
  onClose,
  onCreated,
}: {
  mode: "create" | "rename" | "delete"
  folder?: FolderDTO
  filters: ListFilters
  suggestedName: string
  onClose: () => void
  onCreated: (folder: FolderDTO) => void
}) {
  const client = useQueryClient()
  const router = useRouter()
  const toast = useToast()
  const [name, setName] = useState(mode === "rename" && folder ? folder.name : suggestedName.replace(/^Results for “(.*)”$/, "$1"))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    setPending(true)
    setError(null)
    try {
      if (mode === "create") {
        const created = await api.post<FolderDTO>("/api/app/folders", { name, filters: filtersToParams(filters) })
        await client.invalidateQueries({ queryKey: keys.bootstrap })
        onCreated(created)
        toast(`Saved “${created.name}”. It's in the sidebar under Folders.`)
      } else if (mode === "rename" && folder) {
        await api.patch(`/api/app/folders/${folder.id}`, { name })
        await client.invalidateQueries({ queryKey: keys.bootstrap })
        toast("Folder renamed")
      } else if (mode === "delete" && folder) {
        await api.delete(`/api/app/folders/${folder.id}`)
        router.replace("/inbox")
        await client.invalidateQueries({ queryKey: keys.bootstrap })
        toast(`Deleted “${folder.name}”`)
      }
      onClose()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-4 p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{mode === "create" ? "Save as a folder" : mode === "rename" ? "Rename folder" : `Delete “${folder?.name}”?`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Keeps these filters one click away in the sidebar. Only you see your folders."
              : mode === "delete"
                ? "The conversations stay where they are; only the folder goes."
                : "Folders are only visible to you."}
          </DialogDescription>
        </DialogHeader>
        {mode !== "delete" ? (
          <form
            id="folder-form"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <label className="grid gap-1.5">
              <span className="text-[13px] font-medium text-desk-ink">Folder name</span>
              <input
                autoFocus
                required
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="h-10 rounded-lg border border-desk-line bg-desk-surface px-3 text-[14px] text-desk-ink outline-none focus:border-brand-400 focus:ring-3 focus:ring-brand-400/20"
              />
            </label>
          </form>
        ) : null}
        {error ? <p className="text-[13px] text-red-600 dark:text-red-400">{error}</p> : null}
        <DialogFooter className="-mx-5 -mb-5 p-4">
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          {mode === "delete" ? (
            <Button variant="destructive" disabled={pending} onClick={() => void submit()}>
              {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
              Delete folder
            </Button>
          ) : (
            <Button type="submit" form="folder-form" disabled={pending || !name.trim()} className="bg-brand-400 text-brand-950 hover:bg-brand-300">
              {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
              {mode === "create" ? "Save folder" : "Rename"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ListSkeleton() {
  return (
    <ul className="flex flex-col gap-0.5 px-1 pt-1" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="flex items-start gap-4 px-4 py-3.5">
          <span className="size-9 shrink-0 animate-pulse rounded-full bg-desk-subtle" />
          <span className="flex-1 space-y-2 pt-1">
            <span className="block h-3 w-2/5 animate-pulse rounded bg-desk-subtle" />
            <span className="block h-3 w-4/5 animate-pulse rounded bg-desk-subtle" />
          </span>
        </li>
      ))}
    </ul>
  )
}

function EmptyList({ filters, onClear }: { filters: ListFilters; onClear: () => void }) {
  const searching = Boolean(filters.q)
  const filtered = Boolean(filters.unread || filters.priority)
  const Icon = searching ? IconSearchOff : IconInbox
  const statusWord = filters.status === "all" ? "" : `${filters.status} `
  const message = searching
    ? "Try a customer's name, email or phone number, words from a message, or a conversation number like #42."
    : filtered
      ? "No conversations match these filters."
      : filters.view === "mine"
        ? filters.status === "open"
          ? "Nothing assigned to you right now. Pick one up from Unassigned."
          : `You have no ${statusWord}conversations.`
        : filters.view === "unassigned" && filters.status === "open"
          ? "Every open conversation has someone on it."
          : filters.view === "mentions"
            ? "When a teammate @mentions you in a private note, it shows up here."
            : `No ${statusWord}conversations here.`

  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 px-8 pb-10 text-center">
      <span className="mb-1 inline-flex size-11 items-center justify-center rounded-full bg-desk-subtle text-desk-ink-3">
        <Icon className="size-5" stroke={1.75} />
      </span>
      <p className="text-sm font-semibold text-desk-ink">{searching ? `No results for “${filters.q}”` : filtered ? "Nothing matches" : "All clear"}</p>
      <p className="max-w-64 text-[13px] text-desk-ink-3">{message}</p>
      {searching || filtered ? (
        <button type="button" onClick={onClear} className="mt-1 text-[13px] font-medium text-[#1264d6] hover:underline dark:text-blue-400">
          Clear search and filters
        </button>
      ) : null}
    </div>
  )
}
