"use client"

import Link from "next/link"
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useState } from "react"
import {
  IconBan,
  IconBuilding,
  IconChevronDown,
  IconChevronRight,
  IconDownload,
  IconLoader2,
  IconMail,
  IconMapPin,
  IconMessagePlus,
  IconPhone,
  IconPlus,
  IconShieldCheck,
  IconUsers,
} from "@tabler/icons-react"

import type { ContactListItemDTO, Page } from "@/lib/shared/dto"
import { api, ApiError, errorMessage, query } from "@/lib/client/api"
import { keys, useContactDetail, useDesk } from "@/lib/client/desk-data"
import { CHANNEL_NAMES, formatDuration, formatListTime, formatRelative } from "@/lib/client/format"
import { useToast } from "@/lib/client/toast"
import { ContactFields, DuplicateNotice, EditContactDialog, NotesCard } from "@/components/desk/inbox/details-panel"
import { ImportCustomersDialog } from "@/components/desk/customers/import-customers"
import { NewConversationDialog } from "@/components/desk/new-conversation-dialog"
import { ChannelIcon, ContactAvatar, StatusPill, useNow } from "@/components/desk/parts"
import { ConfirmButton, Field, inputClass, primaryButton } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

type Filter = "all" | "waiting" | "blocked"
type Sort = "recent" | "name" | "newest"
const SORT_LABELS: Record<Sort, string> = { recent: "Recent activity", name: "Name", newest: "Newest customers" }

const filterParams = (filter: Filter) => (filter === "waiting" ? { waiting: "true" } : filter === "blocked" ? { blocked: "true" } : {})

export function CustomersWorkspace({ selectedId }: { selectedId?: string }) {
  const desk = useDesk()
  const search = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const now = useNow()
  const q = search.get("q") ?? ""
  const filter = (["waiting", "blocked"].includes(search.get("filter") ?? "") ? search.get("filter") : "all") as Filter
  const sort = (["name", "newest"].includes(search.get("sort") ?? "") ? search.get("sort") : "recent") as Sort
  const [sheetOpen, setSheetOpen] = useState(false)

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(search.toString())
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const text = next.toString()
    router.replace(`${pathname}${text ? `?${text}` : ""}`, { scroll: false })
  }

  const list = useInfiniteQuery({
    queryKey: ["contacts", { q, filter, sort }],
    queryFn: ({ pageParam }) => api.get<Page<ContactListItemDTO>>(`/api/app/contacts${query({ q, sort, page: pageParam, pageSize: 30, ...filterParams(filter) })}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  })
  const totals = useQuery({
    queryKey: ["contacts", "totals", q],
    queryFn: async () => {
      const [all, waiting, blocked] = await Promise.all(
        (["all", "waiting", "blocked"] as Filter[]).map((option) => api.get<Page<ContactListItemDTO>>(`/api/app/contacts${query({ q, pageSize: 5, ...filterParams(option) })}`))
      )
      return { all: all.total, waiting: waiting.total, blocked: blocked.total }
    },
    staleTime: 30_000,
  })
  const items = useMemo(() => (list.data?.pages ?? []).flatMap((page) => page.items), [list.data])
  const activeId = selectedId ?? items[0]?.id ?? null

  const open = (id: string) => {
    const text = search.toString()
    router.push(`/customers/${id}${text ? `?${text}` : ""}`, { scroll: false })
    setSheetOpen(true)
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]">
      <div className="mx-auto w-full max-w-[1500px] px-3 pt-5 pb-10 sm:px-5 lg:px-[30px]">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold tracking-[-0.015em] text-desk-ink">Customers</h1>
            <p className="mt-1 text-[13px] text-desk-ink-3">
              {totals.data
                ? q
                  ? `${totals.data.all} ${totals.data.all === 1 ? "match" : "matches"} for “${q}”.`
                  : `${totals.data.all} ${totals.data.all === 1 ? "customer" : "customers"}. ${totals.data.waiting} ${totals.data.waiting === 1 ? "is" : "are"} waiting on a reply.`
                : "Everyone who has contacted your team, or that you've added."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Show" className="flex h-[38px] gap-1 rounded-[10px] bg-desk-subtle p-1">
              {(
                [
                  ["all", "All"],
                  ["waiting", "Waiting on us"],
                  ["blocked", "Blocked"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  onClick={() => setParam({ filter: value === "all" ? null : value })}
                  className={cn(
                    "rounded-[8px] px-3 text-[12.5px] font-medium whitespace-nowrap text-[#232941] dark:text-desk-ink-2",
                    filter === value && "bg-brand-300 font-bold text-[#140d05] dark:bg-brand-400 dark:text-brand-950"
                  )}
                >
                  {label}
                  {totals.data ? <span className="tabular-nums"> ({totals.data[value]})</span> : null}
                </button>
              ))}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3.5 text-[12.5px] font-medium hover:bg-desk-subtle">
                {SORT_LABELS[sort]}
                <IconChevronDown className="size-3.5 text-desk-ink-2" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuRadioGroup value={sort} onValueChange={(value) => setParam({ sort: value === "recent" ? null : String(value) })}>
                  {(Object.keys(SORT_LABELS) as Sort[]).map((option) => (
                    <DropdownMenuRadioItem key={option} value={option} closeOnClick>
                      {SORT_LABELS[option]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {desk.isAdmin ? <ImportCustomersDialog /> : null}
            <a
              href="/api/app/contacts/export"
              download
              className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] border border-desk-line bg-desk-surface px-3.5 text-[12.5px] font-medium hover:bg-desk-subtle"
            >
              <IconDownload className="size-4" />
              Export CSV
            </a>
            <AddCustomerDialog onCreated={open} />
          </div>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="overflow-hidden rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_100px_24px] gap-4 border-b border-desk-line px-4 py-3 text-[11.5px] font-semibold tracking-[0.04em] text-desk-ink-3 uppercase md:grid">
              <span>Customer</span>
              <span>Location</span>
              <span>Conversations</span>
              <span className="text-right">Last active</span>
              <span />
            </div>
            {list.isLoading ? (
              <div className="flex justify-center py-16 text-desk-ink-3">
                <IconLoader2 className="size-5 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-8 py-16 text-center">
                <span className="inline-flex size-11 items-center justify-center rounded-full bg-desk-subtle text-desk-ink-3">
                  <IconUsers className="size-5" stroke={1.75} />
                </span>
                <p className="text-sm font-semibold text-desk-ink">{q ? `Nobody matches “${q}”` : filter === "all" ? "No customers yet" : filter === "waiting" ? "Nobody is waiting on you" : "Nobody is blocked"}</p>
                <p className="max-w-xs text-[13px] text-desk-ink-3">
                  {q ? "Try a name, email, phone number or company." : filter === "all" ? "Customers appear here the first time they write to you, or when you add one." : "That's good news."}
                </p>
              </div>
            ) : (
              <ul>
                {items.map((contact) => {
                  const active = contact.id === activeId
                  return (
                    <li key={contact.id} className="border-b border-desk-line last:border-b-0">
                      <button
                        type="button"
                        onClick={() => open(contact.id)}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-left transition-colors md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_110px_100px_24px]",
                          active ? "border-l-[3px] border-brand-400 bg-brand-50 pl-[13px] dark:bg-brand-400/10" : "hover:bg-desk-subtle/70"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <ContactAvatar contact={contact} size={38} />
                          <span className="min-w-0">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-semibold text-desk-ink">{contact.name}</span>
                              {contact.blocked ? <IconBan className="size-3.5 shrink-0 text-red-500" aria-label="Blocked" /> : null}
                            </span>
                            <span className="block truncate text-[12.5px] text-desk-ink-3">{contact.email ?? contact.phone ?? contact.company ?? "No contact details"}</span>
                          </span>
                        </span>
                        <span className="hidden truncate text-[13px] text-desk-ink-2 md:block">{contact.location || contact.company || "—"}</span>
                        <span className="hidden items-center gap-2 text-[13px] text-desk-ink-2 md:flex">
                          <span className="tabular-nums">{contact.conversationCount}</span>
                          {contact.openCount ? (
                            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-400/12 dark:text-brand-300">{contact.openCount} open</span>
                          ) : null}
                        </span>
                        <span className="text-right text-[12.5px] text-desk-ink-3 tabular-nums">{contact.lastActivityAt && now ? formatListTime(contact.lastActivityAt) : "—"}</span>
                        <IconChevronRight className="hidden size-4 text-desk-ink-4 md:block" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {list.hasNextPage ? (
              <div className="border-t border-desk-line p-3 text-center">
                <Button variant="outline" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} className="h-9 rounded-[10px]">
                  {list.isFetchingNextPage ? <IconLoader2 className="size-4 animate-spin" /> : null}
                  Show more customers
                </Button>
              </div>
            ) : null}
          </section>

          <div className="hidden xl:block">{activeId ? <ContactProfile contactId={activeId} /> : null}</div>
        </div>
      </div>
      <Sheet open={sheetOpen && Boolean(selectedId)} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-[400px] max-w-[94vw] gap-0 overflow-y-auto bg-desk-canvas p-3 pt-12 xl:hidden">
          <SheetTitle className="sr-only">Customer</SheetTitle>
          {selectedId ? <ContactProfile contactId={selectedId} /> : null}
        </SheetContent>
      </Sheet>
    </main>
  )
}

function AddCustomerDialog({ onCreated }: { onCreated: (id: string) => void }) {
  const client = useQueryClient()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState({ name: "", email: "", phone: "", company: "", location: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)} className={cn("h-[38px] rounded-[10px] px-3.5", primaryButton)}>
        <IconPlus className="size-4" />
        Add customer
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Add a customer</DialogTitle>
            <DialogDescription>For someone who called or walked in. People who write to you are added automatically.</DialogDescription>
          </DialogHeader>
          <form
            id="add-customer"
            className="grid gap-3"
            onSubmit={async (event) => {
              event.preventDefault()
              setSaving(true)
              setErrors({})
              try {
                const created = await api.post<{ id: string }>("/api/app/contacts", values)
                void client.invalidateQueries({ queryKey: ["contacts"] })
                setOpen(false)
                setValues({ name: "", email: "", phone: "", company: "", location: "" })
                toast("Customer added")
                onCreated(created.id)
              } catch (error) {
                if (error instanceof ApiError && error.fields) setErrors(error.fields)
                toast(errorMessage(error), { tone: "error" })
              } finally {
                setSaving(false)
              }
            }}
          >
            <Field label="Name" error={errors.name}>
              <input className={inputClass} required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} autoFocus />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Email" optional error={errors.email}>
                <input className={inputClass} type="email" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
              </Field>
              <Field label="Phone" optional>
                <input className={inputClass} type="tel" value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} />
              </Field>
              <Field label="Company" optional>
                <input className={inputClass} value={values.company} onChange={(event) => setValues({ ...values, company: event.target.value })} />
              </Field>
              <Field label="Location" optional>
                <input className={inputClass} value={values.location} onChange={(event) => setValues({ ...values, location: event.target.value })} placeholder="Nairobi, Kenya" />
              </Field>
            </div>
          </form>
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-customer" disabled={saving} className={primaryButton}>
              {saving ? <IconLoader2 className="size-4 animate-spin" /> : null}
              Add customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

const card = "rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]"

export function ContactProfile({ contactId }: { contactId: string }) {
  const desk = useDesk()
  const client = useQueryClient()
  const router = useRouter()
  const toast = useToast()
  const detail = useContactDetail(contactId)
  const now = useNow()
  const data = detail.data

  if (detail.isError) return <div className={cn(card, "p-6 text-center text-[13px] text-desk-ink-3")}>{errorMessage(detail.error)}</div>
  if (!data) {
    return (
      <div className={cn(card, "flex justify-center p-10 text-desk-ink-3")}>
        <IconLoader2 className="size-5 animate-spin" />
      </div>
    )
  }
  const contact = data.contact
  const since = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(contact.createdAt))

  return (
    <div className="space-y-2">
      <section className={card}>
        <div className="flex gap-4 px-5 pt-5">
          <ContactAvatar contact={contact} size={60} className="text-[22px]" />
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[17px] font-bold tracking-[-0.01em] text-desk-ink">{contact.name}</h2>
              {contact.blocked ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-full bg-[#fde6e8] px-2 text-[10.5px] font-semibold text-[#c42b24] dark:bg-red-400/12 dark:text-red-300">
                  <IconBan className="size-3" /> Blocked
                </span>
              ) : null}
              <EditContactDialog contact={contact} />
            </div>
            <p className="text-[12.5px] text-desk-ink-3">Customer since {since}</p>
          </div>
        </div>
        <ul className="mt-3 space-y-1 px-5 text-[13px] text-[#23315f] dark:text-desk-ink-2">
          {[
            { icon: IconMail, value: contact.email, href: contact.email ? `mailto:${contact.email}` : null },
            { icon: IconPhone, value: contact.phone, href: contact.phone ? `tel:${contact.phone}` : null },
            { icon: IconBuilding, value: contact.company, href: null },
            { icon: IconMapPin, value: contact.location, href: null },
          ]
            .filter((row) => row.value)
            .map(({ icon: Icon, value, href }) => (
              <li key={value} className="flex h-6 items-center gap-3">
                <Icon className="size-4 shrink-0 text-desk-ink-3" stroke={1.75} />
                {href ? (
                  <a href={href} className="truncate hover:underline">
                    {value}
                  </a>
                ) : (
                  <span className="truncate">{value}</span>
                )}
              </li>
            ))}
        </ul>
        <div className="flex flex-wrap gap-2 px-5 pt-3 pb-4">
          <NewConversationDialog
            prefill={{ name: contact.name, email: contact.email, phone: contact.phone }}
            trigger={
              <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-line px-3 text-[13px] font-medium hover:bg-desk-subtle">
                <IconMessagePlus className="size-4" /> New conversation
              </button>
            }
          />
          {contact.email ? (
            <a href={`mailto:${contact.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-line px-3 text-[13px] font-medium hover:bg-desk-subtle">
              <IconMail className="size-4" /> Email
            </a>
          ) : null}
        </div>
        <ContactFields contact={contact} className="px-5 pb-3" />
        {data.channels.length ? (
          <div className="flex flex-wrap gap-1.5 border-t border-desk-line px-5 py-3">
            {data.channels.map((channel) => (
              <span key={channel.inboxId} className="inline-flex h-6 items-center gap-1.5 rounded-full bg-desk-subtle px-2.5 text-[11px] font-medium text-desk-ink-2" title={channel.inboxName}>
                <ChannelIcon channel={channel.channel} colored className="size-3.5" />
                {channel.handle ?? CHANNEL_NAMES[channel.channel]}
                {channel.verified ? <IconShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-label="Verified sign-in" /> : null}
              </span>
            ))}
          </div>
        ) : null}
        {data.possibleDuplicates.length ? (
          <div className="pb-3">
            <DuplicateNotice contactId={contact.id} duplicates={data.possibleDuplicates} />
          </div>
        ) : null}
        <dl className="grid grid-cols-3 gap-2.5 border-t border-desk-line px-5 py-4">
          {[
            { label: "Conversations", value: String(data.stats.conversations) },
            { label: "Satisfaction", value: data.stats.csatScore === null ? "—" : `${data.stats.csatScore}%` },
            { label: "Avg response", value: data.stats.avgFirstResponse === null ? "—" : formatDuration(data.stats.avgFirstResponse) },
          ].map((stat) => (
            <div key={stat.label} className="flex h-[66px] flex-col items-center justify-center rounded-[10px] bg-desk-subtle">
              <dd className="text-[17px] font-bold text-desk-ink tabular-nums">{stat.value}</dd>
              <dt className="mt-1 text-[11px] text-[#5b698a] dark:text-desk-ink-3">{stat.label}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section className={cn(card, "px-5 py-4")}>
        <h3 className="text-[15px] font-bold text-desk-ink">
          Conversations <span className="font-normal text-desk-ink-3">({data.stats.conversations})</span>
        </h3>
        {data.conversations.length === 0 ? (
          <p className="mt-2 text-[13px] text-desk-ink-3">No conversations yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-desk-line">
            {data.conversations.map((item) => (
              <li key={item.id}>
                <Link href={`/inbox?c=${item.number}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-desk-ink">{item.subject || item.lastMessagePreview || `Conversation #${item.number}`}</span>
                    <span className="flex items-center gap-1 text-[12px] text-desk-ink-3">
                      <ChannelIcon channel={item.channel} className="size-3" /> {CHANNEL_NAMES[item.channel]} · #{item.number} · {now ? formatRelative(item.lastMessageAt, now) : ""}
                    </span>
                  </span>
                  <StatusPill status={item.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <NotesCard contactId={contact.id} notes={data.notes} />

      {desk.isAdmin ? (
        <section className={cn(card, "flex items-center justify-between gap-3 px-5 py-3")}>
          <span className="text-[12.5px] text-desk-ink-3">Delete the customer and all their conversations.</span>
          <ConfirmButton
            label="Delete"
            title={`Delete ${contact.name}?`}
            description="Their profile, notes and every conversation with them are deleted. This can't be undone."
            onConfirm={async () => {
              try {
                await api.delete(`/api/app/contacts/${contact.id}`)
                void client.invalidateQueries({ queryKey: ["contacts"] })
                client.removeQueries({ queryKey: keys.contact(contact.id) })
                toast(`${contact.name} deleted`)
                router.push("/customers")
              } catch (error) {
                toast(errorMessage(error), { tone: "error" })
              }
            }}
          />
        </section>
      ) : null}
    </div>
  )
}
