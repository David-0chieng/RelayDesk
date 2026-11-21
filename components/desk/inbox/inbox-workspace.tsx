"use client"

import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"
import { IconArrowRight, IconCircleCheckFilled, IconCircleDashed, IconExternalLink, IconMessageCircle } from "@tabler/icons-react"

import type { ConversationDTO, ConversationListItemDTO } from "@/lib/shared/dto"
import { api, errorMessage } from "@/lib/client/api"
import { keys, useConversation, useDesk } from "@/lib/client/desk-data"
import { ConversationList } from "@/components/desk/inbox/conversation-list"
import { ConversationPane } from "@/components/desk/inbox/conversation-pane"
import { DetailsPanel } from "@/components/desk/inbox/details-panel"
import { useInboxParams } from "@/components/desk/inbox/params"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

export function InboxWorkspace() {
  const desk = useDesk()
  const client = useQueryClient()
  const { filters, selectedNumber, folderId, update } = useInboxParams()
  const [items, setItems] = useState<ConversationListItemDTO[]>([])
  const [detailsOpen, setDetailsOpen] = useState(false)

  // The URL holds the conversation number; find its id in the list, or look it up (deep links).
  const known = selectedNumber ? items.find((item) => item.number === selectedNumber) : undefined
  const lookup = useQuery({
    queryKey: ["conversation-number", selectedNumber],
    queryFn: async () => {
      const dto = await api.get<ConversationDTO>(`/api/app/conversations/${selectedNumber}`)
      client.setQueryData(keys.conversation(dto.id), dto)
      return dto.id
    },
    enabled: Boolean(selectedNumber) && !known,
    staleTime: Infinity,
    retry: false,
  })
  const selectedId = known?.id ?? lookup.data ?? null
  const conversation = useConversation(selectedId)

  const open = useCallback((number: number) => update({ c: String(number) }, "push"), [update])
  const onItems = useCallback((list: ConversationListItemDTO[]) => setItems(list), [])

  // Alt+J / Alt+K: next and previous conversation in the list.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.altKey || event.metaKey || event.ctrlKey || (event.code !== "KeyJ" && event.code !== "KeyK")) return
      if (!items.length) return
      event.preventDefault()
      const index = items.findIndex((item) => item.number === selectedNumber)
      const next = event.code === "KeyJ" ? Math.min(items.length - 1, index + 1) : Math.max(0, index - 1)
      if (items[next]) open(items[next].number)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [items, selectedNumber, open])

  const showPane = Boolean(selectedNumber)

  return (
    <>
      <main className="flex min-h-0 flex-1 gap-[3px] px-2 pt-[3px] pb-2 sm:pr-3 sm:pb-3 sm:pl-3.5">
        <ConversationList
          filters={filters}
          folderId={folderId}
          selectedId={selectedId}
          onSelect={(item) => open(item.number)}
          onChange={(patch) => update(patch)}
          onItems={onItems}
          className={cn("w-full shrink-0 md:flex md:w-[340px] 2xl:w-[400px]", showPane && "hidden")}
        />
        {conversation.data ? (
          <>
            <ConversationPane
              conversation={conversation.data}
              onBack={() => update({ c: null })}
              onOpenDetails={() => setDetailsOpen(true)}
              className={cn("flex-1 md:flex", !showPane && "hidden")}
            />
            <DetailsPanel conversation={conversation.data} onOpenConversation={open} className="hidden w-[320px] shrink-0 min-[85rem]:block 2xl:w-[340px]" />
          </>
        ) : (
          <section className={cn("hidden min-w-0 flex-1 items-center justify-center rounded-xl border border-desk-line bg-desk-surface md:flex", showPane && "flex")}>
            {selectedNumber && (lookup.isError || conversation.isError) ? (
              <div className="max-w-xs px-6 text-center">
                <p className="text-sm font-semibold text-desk-ink">Can&apos;t open #{selectedNumber}</p>
                <p className="mt-1 text-[13px] text-desk-ink-3">{errorMessage(lookup.error ?? conversation.error)}</p>
                <button type="button" onClick={() => update({ c: null })} className="mt-3 text-[13px] font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                  Back to the list
                </button>
              </div>
            ) : selectedNumber ? (
              <p className="text-[13px] text-desk-ink-3">Opening #{selectedNumber}…</p>
            ) : desk.hasConversations ? (
              <div className="flex max-w-xs flex-col items-center px-6 text-center">
                <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-desk-subtle text-desk-ink-3">
                  <IconMessageCircle className="size-6" stroke={1.6} />
                </span>
                <p className="text-sm font-semibold text-desk-ink">Pick a conversation</p>
                <p className="mt-1 text-[13px] text-desk-ink-3">Choose one from the list to read and reply. Alt+J and Alt+K move through the list.</p>
              </div>
            ) : (
              <GettingStarted />
            )}
          </section>
        )}
      </main>

      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent side="right" className="w-[360px] max-w-[92vw] gap-0 bg-desk-canvas p-3 pt-12 sm:max-w-[360px]">
          <SheetTitle className="sr-only">Details</SheetTitle>
          {conversation.data ? (
            <DetailsPanel
              conversation={conversation.data}
              onOpenConversation={(number) => {
                setDetailsOpen(false)
                open(number)
              }}
              className="h-full"
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  )
}

/** First-run checklist, until the workspace's first conversation arrives. */
function GettingStarted() {
  const desk = useDesk()
  const widget = desk.inboxes.find((inbox) => inbox.channel === "widget" && inbox.widgetToken)
  const steps = [
    {
      done: desk.hasConversations,
      title: "Put the chat on your website",
      body: "Paste one line of code before </body>. Visitors' messages land here.",
      href: widget ? `/settings/inboxes/${widget.id}` : "/settings/inboxes/new",
      cta: "Get the code",
      admin: true,
    },
    {
      done: desk.inboxes.some((inbox) => inbox.channel !== "widget"),
      title: "Connect email, WhatsApp, Messenger or Instagram",
      body: "Answer every channel from this one inbox.",
      href: "/settings/inboxes/new",
      cta: "Add an inbox",
      admin: true,
    },
    {
      done: desk.agents.length > 1,
      title: "Invite your team",
      body: "Share the work. Conversations are assigned to whoever is online.",
      href: "/settings/team",
      cta: "Invite people",
      admin: true,
    },
    {
      done: desk.cannedResponses.length > 0,
      title: "Save replies you send often",
      body: "Type / in any reply to drop them in, with the customer's name filled in.",
      href: "/settings/canned-responses",
      cta: "Add saved replies",
      admin: true,
    },
    {
      done: desk.labels.length > 0,
      title: "Organize with labels",
      body: "Tag conversations like Billing or Bug, and filter by them in the sidebar.",
      href: "/settings/labels",
      cta: "Create labels",
      admin: true,
    },
  ].filter((step) => !step.admin || desk.isAdmin)
  const done = steps.filter((step) => step.done).length

  return (
    <div className="w-full max-w-[520px] px-6 py-8">
      <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">Welcome to RelayDesk</p>
      <h2 className="mt-1 text-[22px] font-bold tracking-[-0.015em] text-desk-ink">Hey {desk.me.name.split(" ")[0]} 👋 Let&apos;s get your inbox ready</h2>
      <p className="mt-1.5 text-[13.5px] text-desk-ink-2">
        {desk.isAdmin
          ? `You're ${done} of ${steps.length} steps in. Your first conversation shows up here the moment a customer writes.`
          : "There are no conversations yet. They'll show up here the moment a customer writes."}
      </p>
      {desk.isAdmin ? (
        <ol className="mt-5 divide-y divide-desk-line overflow-hidden rounded-xl border border-desk-line">
          {steps.map((step) => (
            <li key={step.title} className="flex items-start gap-3 bg-desk-surface px-4 py-3.5">
              {step.done ? (
                <IconCircleCheckFilled className="mt-0.5 size-5 shrink-0 text-emerald-500" />
              ) : (
                <IconCircleDashed className="mt-0.5 size-5 shrink-0 text-desk-ink-4" />
              )}
              <div className="min-w-0 flex-1">
                <p className={cn("text-[13.5px] font-semibold", step.done ? "text-desk-ink-3 line-through decoration-desk-ink-4" : "text-desk-ink")}>{step.title}</p>
                {!step.done ? <p className="mt-0.5 text-[12.5px] text-desk-ink-3">{step.body}</p> : null}
              </div>
              {!step.done ? (
                <Link href={step.href} className="inline-flex shrink-0 items-center gap-1 self-center text-[12.5px] font-semibold text-[#1264d6] hover:underline dark:text-blue-400">
                  {step.cta}
                  <IconArrowRight className="size-3.5" />
                </Link>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}
      {widget?.widgetToken ? (
        <a
          href={`/widget/${widget.widgetToken}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-desk-ink-2 hover:text-desk-ink"
        >
          Try it: open your chat as a customer would
          <IconExternalLink className="size-3.5" />
        </a>
      ) : null}
    </div>
  )
}
