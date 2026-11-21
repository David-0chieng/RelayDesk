"use client"

import { useEffect, useMemo, useState } from "react"
import {
  IconArrowLeft,
  IconBell,
  IconBellOff,
  IconChevronDown,
  IconCircleCheck,
  IconClockPause,
  IconDots,
  IconFlag3,
  IconLayoutSidebarRightExpand,
  IconLink,
  IconMailExclamation,
  IconRotateClockwise,
  IconUserPlus,
  IconUsersGroup,
} from "@tabler/icons-react"

import type { ConversationDTO } from "@/lib/shared/dto"
import { PRIORITIES, type Priority } from "@/lib/shared/types"
import { api } from "@/lib/client/api"
import { flattenMessages, useDesk, useMessages } from "@/lib/client/desk-data"
import { CHANNEL_NAMES, PRIORITY_NAMES } from "@/lib/client/format"
import { usePresence } from "@/lib/client/presence"
import { useToast } from "@/lib/client/toast"
import { useMarkReadWhileOpen } from "@/components/desk/desk-provider"
import { snoozeOptions, useConversationActions } from "@/components/desk/inbox/actions"
import { Composer } from "@/components/desk/inbox/composer"
import { MacroButton } from "@/components/desk/inbox/macros"
import { Thread } from "@/components/desk/inbox/thread"
import { AgentAvatar, ChannelIcon, ContactAvatar, IdentityBadge, PriorityIcon, SlaChip } from "@/components/desk/parts"
import {
  DropdownMenu,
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const headerButton =
  "inline-flex size-[42px] shrink-0 items-center justify-center rounded-[12px] border border-desk-line bg-desk-surface text-[#1b2340] outline-none transition-colors hover:bg-desk-subtle focus-visible:ring-3 focus-visible:ring-brand-400/40 dark:text-desk-ink-2 [&_svg]:size-[19px]"

export function ConversationPane({
  conversation,
  onBack,
  onOpenDetails,
  onResolved,
  className,
}: {
  conversation: ConversationDTO
  onBack: () => void
  onOpenDetails: () => void
  /** Called after resolving, so the workspace can move to the next conversation. */
  onResolved?: () => void
  className?: string
}) {
  const actions = useConversationActions()
  const messages = useMessages(conversation.id)
  const list = useMemo(() => flattenMessages(messages.data), [messages.data])
  const presence = usePresence(conversation.id)
  const replying = presence.agents.filter((agent) => agent.state === "typing" && !agent.note)
  const [focusSignal, setFocusSignal] = useState<{ mode: "reply" | "note"; at: number }>()
  // Where the "New messages" line goes: the unread count when the conversation opened, pinned to a
  // message once the thread loads, so it doesn't move as more messages arrive.
  const [opened, setOpened] = useState({ id: conversation.id, unread: conversation.unreadCount })
  if (opened.id !== conversation.id) setOpened({ id: conversation.id, unread: conversation.unreadCount })
  const [anchor, setAnchor] = useState<{ id: string; messageId: string | null } | null>(null)
  if (list.length && anchor?.id !== conversation.id && opened.id === conversation.id) {
    const incoming = list.filter((message) => message.type === "incoming")
    setAnchor({ id: conversation.id, messageId: opened.unread ? (incoming[Math.max(0, incoming.length - opened.unread)]?.id ?? null) : null })
  }
  const firstUnreadId = anchor?.id === conversation.id ? anchor.messageId : null

  useMarkReadWhileOpen(conversation.id, conversation.unreadCount)

  // Let teammates see who has this conversation open (collision detection).
  useEffect(() => {
    const ping = (state: "viewing" | "idle") => void api.post(`/api/app/conversations/${conversation.id}/typing`, { state }).catch(() => {})
    ping("viewing")
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") ping("viewing")
    }, 15_000)
    return () => {
      clearInterval(timer)
      ping("idle")
    }
  }, [conversation.id])

  const resolve = () => {
    void actions.update(conversation, { status: "resolved" }, { message: `Resolved #${conversation.number}`, undo: { status: conversation.status } })
    onResolved?.()
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.altKey || event.metaKey || event.ctrlKey) return
      const key = event.code
      if (key === "KeyE") {
        event.preventDefault()
        if (conversation.status !== "resolved") resolve()
      } else if (key === "KeyL") {
        event.preventDefault()
        setFocusSignal({ mode: "reply", at: Date.now() })
      } else if (key === "KeyP") {
        event.preventDefault()
        setFocusSignal({ mode: "note", at: Date.now() })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  return (
    <section aria-label={`Conversation with ${conversation.contact.name}`} className={cn("flex min-h-0 min-w-0 flex-col gap-[3px]", className)}>
      <Header conversation={conversation} onBack={onBack} onOpenDetails={onOpenDetails} onResolve={resolve} viewers={presence.agents} />
      <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
        {messages.isLoading ? (
          <div className="flex flex-1 items-center justify-center text-[13px] text-desk-ink-3">Loading messages…</div>
        ) : (
          <Thread
            conversationId={conversation.id}
            messages={list}
            contact={conversation.contact}
            channel={conversation.channel}
            firstUnreadId={firstUnreadId}
            hasOlder={Boolean(messages.hasNextPage)}
            loadingOlder={messages.isFetchingNextPage}
            onLoadOlder={() => void messages.fetchNextPage()}
            onRetry={(message) => void api.post(`/api/app/conversations/${conversation.id}/messages/${message.id}/retry`).catch(() => {})}
          />
        )}
      </div>
      {replying.length ? (
        <p className="rounded-lg bg-brand-100 px-3 py-1.5 text-[12px] font-medium text-brand-800 dark:bg-brand-400/12 dark:text-brand-300" role="status">
          {replying.map((agent) => agent.name.split(" ")[0]).join(" and ")} {replying.length === 1 ? "is" : "are"} replying right now, so check before you answer.
        </p>
      ) : null}
      <Composer key={conversation.id} conversation={conversation} focusSignal={focusSignal} />
    </section>
  )
}

function Header({
  conversation,
  onBack,
  onOpenDetails,
  onResolve,
  viewers,
}: {
  conversation: ConversationDTO
  onBack: () => void
  onOpenDetails: () => void
  onResolve: () => void
  viewers: { userId: string; name: string; state: "viewing" | "typing"; note: boolean }[]
}) {
  const desk = useDesk()
  const actions = useConversationActions()
  const toast = useToast()
  const inbox = desk.inboxesById.get(conversation.inboxId)
  const assignee = conversation.assigneeId ? desk.agentsById.get(conversation.assigneeId) : null
  const handle = conversation.channel === "email" ? conversation.contact.email : conversation.channel === "whatsapp" ? conversation.contact.phone : conversation.contact.email
  const resolved = conversation.status === "resolved"

  return (
    <header className="flex h-[76px] shrink-0 items-center gap-3 rounded-xl border border-desk-line bg-desk-surface px-3 shadow-[0_1px_2px_rgb(16_24_40/0.04)] sm:gap-4 sm:pr-4 sm:pl-[17px]">
      <button type="button" onClick={onBack} className={cn(headerButton, "size-9 border-none md:hidden")} aria-label="Back to conversations">
        <IconArrowLeft />
      </button>
      <ContactAvatar contact={conversation.contact} size={50} channel={conversation.channel} className="hidden text-[18px] sm:inline-flex" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-[18px] font-bold tracking-[-0.01em] text-desk-ink">{conversation.contact.name}</p>
          <IdentityBadge status={conversation.identityStatus} compact />
          <PriorityIcon priority={conversation.priority} />
        </div>
        <div className="mt-[3px] flex min-w-0 items-center gap-2 text-[12.5px] text-desk-ink-2">
          <button
            type="button"
            title="Copy a link to this conversation"
            onClick={() => {
              void navigator.clipboard?.writeText(`${window.location.origin}/inbox?c=${conversation.number}`)
              toast(`Link to #${conversation.number} copied`)
            }}
            className="shrink-0 font-semibold text-desk-ink hover:underline"
          >
            #{conversation.number}
          </button>
          <span className="flex min-w-0 items-center gap-1 truncate">
            <ChannelIcon channel={conversation.channel} colored className="size-3.5" />
            <span className="truncate">{inbox?.name ?? CHANNEL_NAMES[conversation.channel]}</span>
          </span>
          {handle ? <span className="hidden truncate text-desk-ink-3 min-[100rem]:inline">{handle}</span> : null}
          {conversation.slaDueAt && !resolved ? <SlaChip dueAt={conversation.slaDueAt} className="hidden sm:inline-flex" /> : null}
        </div>
      </div>

      {viewers.length ? (
        <div className="hidden -space-x-2 lg:flex">
          {viewers.slice(0, 3).map((viewer) => {
            const agent = desk.agentsById.get(viewer.userId)
            return (
              <Tooltip key={viewer.userId}>
                <TooltipTrigger render={<span className="rounded-full ring-2 ring-desk-surface" />}>
                  <AgentAvatar agent={agent ?? { id: viewer.userId, name: viewer.name, avatarUrl: null }} size={28} />
                </TooltipTrigger>
                <TooltipContent>
                  {viewer.name} is {viewer.state === "typing" ? (viewer.note ? "writing a note" : "replying") : "viewing"}
                </TooltipContent>
              </Tooltip>
            )
          })}
        </div>
      ) : null}

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(headerButton, "w-auto gap-2 px-2.5 text-[13px] font-medium")} aria-label={assignee ? `Assigned to ${assignee.name}` : "Assign"}>
            {assignee ? <AgentAvatar agent={assignee} size={24} /> : <IconUserPlus />}
            <span className="hidden max-w-[110px] truncate 2xl:inline">{assignee ? (assignee.id === desk.me.id ? "You" : assignee.name.split(" ")[0]) : "Assign"}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-60">
            <DropdownMenuRadioGroup
              value={conversation.assigneeId ?? "none"}
              onValueChange={(value) => {
                const assigneeId = value === "none" ? null : String(value)
                const name = assigneeId ? desk.agentsById.get(assigneeId)?.name : null
                void actions.update(conversation, { assigneeId }, { message: assigneeId ? `Assigned to ${assigneeId === desk.me.id ? "you" : name}` : "Unassigned" })
              }}
            >
              <DropdownMenuRadioItem value={desk.me.id} closeOnClick>
                <AgentAvatar agent={desk.me} size={20} /> Assign to me
              </DropdownMenuRadioItem>
              <DropdownMenuSeparator />
              {desk.agents
                .filter((agent) => agent.id !== desk.me.id && (agent.role === "admin" || inbox?.memberIds.includes(agent.id)))
                .map((agent) => (
                  <DropdownMenuRadioItem key={agent.id} value={agent.id} closeOnClick>
                    <AgentAvatar agent={agent} size={20} showPresence />
                    {agent.name}
                  </DropdownMenuRadioItem>
                ))}
              <DropdownMenuSeparator />
              <DropdownMenuRadioItem value="none" closeOnClick>
                Unassigned
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex">
          {resolved ? (
            <button
              type="button"
              onClick={() => void actions.update(conversation, { status: "open" }, { message: `Reopened #${conversation.number}` })}
              className="inline-flex h-[42px] items-center gap-2 rounded-l-[12px] border border-desk-line bg-desk-surface px-3 text-[13px] font-semibold text-desk-ink hover:bg-desk-subtle"
            >
              <IconRotateClockwise className="size-[18px]" />
              <span className="hidden sm:inline">Reopen</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onResolve}
              title="Resolve (Alt+E)"
              className="inline-flex h-[42px] items-center gap-2 rounded-l-[12px] bg-brand-400 px-3 text-[13px] font-semibold text-brand-950 hover:bg-brand-300"
            >
              <IconCircleCheck className="size-[18px]" />
              <span className="hidden sm:inline">Resolve</span>
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="More status options"
              className={cn(
                "inline-flex h-[42px] w-8 items-center justify-center rounded-r-[12px] border-l outline-none",
                resolved ? "border border-l-0 border-desk-line bg-desk-surface hover:bg-desk-subtle" : "border-brand-950/15 bg-brand-400 text-brand-950 hover:bg-brand-300"
              )}
            >
              <IconChevronDown className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {conversation.status !== "pending" ? (
                <DropdownMenuItem onClick={() => void actions.update(conversation, { status: "pending" }, { message: "Marked as pending", undo: { status: conversation.status } })}>
                  <IconMailExclamation />
                  Mark as pending (waiting on customer)
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => void actions.update(conversation, { status: "open" }, { message: "Moved back to open" })}>
                  <IconRotateClockwise />
                  Move back to open
                </DropdownMenuItem>
              )}
              <DropdownMenuGroup>
                <DropdownMenuLabel>Snooze</DropdownMenuLabel>
                {snoozeOptions().map((option) => (
                  <DropdownMenuItem
                    key={option.label}
                    onClick={() =>
                      void actions.update(
                        conversation,
                        { status: "snoozed", snoozedUntil: option.until?.toISOString() ?? null },
                        { message: `Snoozed ${option.label.toLowerCase()}`, undo: { status: conversation.status } }
                      )
                    }
                  >
                    <IconClockPause />
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <MacroButton conversationId={conversation.id} className={cn(headerButton, "hidden sm:inline-flex")} />

        <DropdownMenu>
          <DropdownMenuTrigger className={cn(headerButton, "hidden sm:inline-flex")} aria-label="More actions">
            <IconDots stroke={2} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem onClick={() => void actions.markUnread(conversation)}>
              <IconMailExclamation />
              Mark as unread
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <IconFlag3 />
                Priority
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                <DropdownMenuRadioGroup
                  value={conversation.priority}
                  onValueChange={(value) => void actions.update(conversation, { priority: value as Priority }, { message: `Priority: ${PRIORITY_NAMES[value as Priority]}` })}
                >
                  {[...PRIORITIES].reverse().map((priority) => (
                    <DropdownMenuRadioItem key={priority} value={priority} closeOnClick>
                      <PriorityIcon priority={priority} />
                      {PRIORITY_NAMES[priority]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {desk.teams.length ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <IconUsersGroup />
                  Team
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48">
                  <DropdownMenuRadioGroup
                    value={conversation.teamId ?? "none"}
                    onValueChange={(value) => {
                      const teamId = value === "none" ? null : String(value)
                      void actions.update(conversation, { teamId }, { message: teamId ? `Moved to ${desk.teamsById.get(teamId)?.name}` : "Team removed" })
                    }}
                  >
                    {desk.teams.map((team) => (
                      <DropdownMenuRadioItem key={team.id} value={team.id} closeOnClick>
                        {team.name}
                      </DropdownMenuRadioItem>
                    ))}
                    <DropdownMenuRadioItem value="none" closeOnClick>
                      No team
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            <DropdownMenuItem onClick={() => void actions.update(conversation, { muted: !conversation.muted }, { message: conversation.muted ? "Unmuted" : "Muted" })}>
              {conversation.muted ? <IconBell /> : <IconBellOff />}
              {conversation.muted ? "Unmute" : "Mute"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/inbox?c=${conversation.number}`)
                toast(`Link to #${conversation.number} copied`)
              }}
            >
              <IconLink />
              Copy link
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button type="button" onClick={onOpenDetails} className={cn(headerButton, "min-[85rem]:hidden")} aria-label="Customer and conversation details">
          <IconLayoutSidebarRightExpand stroke={1.75} />
        </button>
      </div>
    </header>
  )
}
