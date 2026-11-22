"use client"

import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import {
  IconArrowRight,
  IconBan,
  IconBuilding,
  IconChevronDown,
  IconExternalLink,
  IconList,
  IconLoader2,
  IconMail,
  IconMapPin,
  IconPencil,
  IconPhone,
  IconShieldCheck,
  IconTrash,
  IconUser,
} from "@tabler/icons-react"

import type { ContactDTO, ConversationDTO } from "@/lib/shared/dto"
import { PRIORITIES, type ConversationStatus, type Priority } from "@/lib/shared/types"
import { api, ApiError, errorMessage } from "@/lib/client/api"
import { keys, useContactDetail, useDesk } from "@/lib/client/desk-data"
import { CHANNEL_NAMES, formatDateTime, formatDuration, formatRelative, PRIORITY_NAMES, STATUS_NAMES } from "@/lib/client/format"
import { useToast } from "@/lib/client/toast"
import { useConversationActions } from "@/components/desk/inbox/actions"
import { AgentAvatar, ChannelIcon, ContactAvatar, LabelChip, PriorityIcon, SlaChip, StatusPill, useNow } from "@/components/desk/parts"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

const card = "rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]"
const cardTitle = "text-[15px] font-bold tracking-[-0.01em] text-desk-ink"
const linkButton = "inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#1264d6] hover:underline dark:text-blue-400"

type PanelTab = "customer" | "conversation"

export function DetailsPanel({ conversation, onOpenConversation, className }: { conversation: ConversationDTO; onOpenConversation: (number: number) => void; className?: string }) {
  const [tab, setTab] = useState<PanelTab>("customer")
  return (
    <aside aria-label="Details" className={cn("min-h-0 overflow-y-auto [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]", className)}>
      <Tabs value={tab} onValueChange={(value) => setTab(value as PanelTab)} className="gap-0">
        <TabsList className="h-auto w-full gap-1 rounded-none rounded-t-xl border border-b-0 border-desk-line bg-desk-subtle px-1 pt-[5px] pb-0 group-data-horizontal/tabs:h-auto">
          <PanelTabTrigger value="customer" active={tab === "customer"}>
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-brand-400">
              <IconUser className="size-3.5 text-[#1f1608]" stroke={2.25} />
            </span>
            Customer
          </PanelTabTrigger>
          <PanelTabTrigger value="conversation" active={tab === "conversation"}>
            <IconList className="size-[18px]" stroke={2} />
            Conversation
          </PanelTabTrigger>
        </TabsList>
        <TabsContent value="customer" className="flex flex-col gap-1.5">
          <CustomerCards conversation={conversation} onOpenConversation={onOpenConversation} />
        </TabsContent>
        <TabsContent value="conversation" className="flex flex-col gap-1.5">
          <ConversationCard conversation={conversation} />
          <LabelsCard conversation={conversation} />
        </TabsContent>
      </Tabs>
    </aside>
  )
}

function PanelTabTrigger({ value, active, children }: { value: PanelTab; active: boolean; children: React.ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="relative h-14 gap-2.5 rounded-t-[10px] rounded-b-none border-none text-[13px] font-semibold text-desk-ink hover:text-desk-ink data-active:bg-desk-surface data-active:text-brand-800 group-data-[variant=default]/tabs-list:data-active:shadow-none dark:text-desk-ink-2 dark:data-active:border-transparent dark:data-active:bg-desk-surface dark:data-active:text-brand-300"
    >
      {children}
      {active && <span className="absolute inset-x-4 bottom-0 h-[3px] rounded-full bg-brand-400" />}
    </TabsTrigger>
  )
}

function CustomerCards({ conversation, onOpenConversation }: { conversation: ConversationDTO; onOpenConversation: (number: number) => void }) {
  const detail = useContactDetail(conversation.contact.id)
  const data = detail.data
  if (detail.isLoading || !data) {
    return (
      <section className={cn(card, "rounded-t-none border-t-0 px-[18px] py-8 shadow-none")}>
        {detail.isError ? (
          <p className="text-center text-[13px] text-desk-ink-3">{errorMessage(detail.error)}</p>
        ) : (
          <div className="flex justify-center text-desk-ink-3">
            <IconLoader2 className="size-5 animate-spin" />
          </div>
        )}
      </section>
    )
  }
  const contact = data.contact
  const others = data.conversations.filter((item) => item.id !== conversation.id)
  return (
    <>
      <section className={cn(card, "rounded-t-none border-t-0 shadow-none")}>
        <div className="flex gap-4 px-[18px] pt-[30px] 2xl:gap-5">
          <ContactAvatar contact={contact} size={68} className="text-[25px] font-medium" />
          <div className="min-w-0 flex-1 pt-[3px]">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-[16.5px] font-bold tracking-[-0.01em] text-desk-ink">{contact.name}</h2>
              {contact.blocked ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-full bg-[#fde6e8] px-2 text-[10.5px] font-semibold text-[#c42b24] dark:bg-red-400/12 dark:text-red-300">
                  <IconBan className="size-3" /> Blocked
                </span>
              ) : null}
              <EditContactDialog contact={contact} />
            </div>
            <ul className="mt-[3px] text-[13px] text-[#23315f] dark:text-desk-ink-2">
              {[
                { icon: IconMail, value: contact.email, href: contact.email ? `mailto:${contact.email}` : null },
                { icon: IconPhone, value: contact.phone, href: contact.phone ? `tel:${contact.phone}` : null },
                { icon: IconBuilding, value: contact.company, href: null },
                { icon: IconMapPin, value: contact.location, href: null },
              ]
                .filter((row) => row.value)
                .map(({ icon: Icon, value, href }) => (
                  <li key={value} className="flex h-7 items-center gap-3">
                    <Icon className="size-4 shrink-0 text-[#1d2a55] dark:text-desk-ink-3" stroke={1.75} />
                    {href ? (
                      <a href={href} className="truncate hover:underline">
                        {value}
                      </a>
                    ) : (
                      <span className="truncate">{value}</span>
                    )}
                  </li>
                ))}
              {!contact.email && !contact.phone ? <li className="pt-1 text-[12.5px] text-desk-ink-3">No email or phone yet.</li> : null}
            </ul>
          </div>
        </div>
        {data.channels.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5 px-[18px]">
            {data.channels.map((channel) => (
              <span key={channel.inboxId} className="inline-flex h-6 items-center gap-1.5 rounded-full bg-desk-subtle px-2.5 text-[11px] font-medium text-desk-ink-2" title={channel.inboxName}>
                <ChannelIcon channel={channel.channel} colored className="size-3.5" />
                {channel.handle ?? CHANNEL_NAMES[channel.channel]}
                {channel.verified ? <IconShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-label="Verified sign-in" /> : null}
              </span>
            ))}
          </div>
        ) : null}
        <ContactFields contact={contact} className="mx-[18px] mt-3" />
        {data.possibleDuplicates.length ? <DuplicateNotice contactId={contact.id} duplicates={data.possibleDuplicates} /> : null}
        <div className="mx-[18px] mt-[22px] h-px bg-desk-line" />
        <dl className="grid grid-cols-3 gap-2.5 px-[18px] pt-[11px] pb-[13px]">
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

      <PreviousConversations items={others} onOpen={onOpenConversation} contactId={contact.id} />
      <LabelsCard conversation={conversation} />
      <NotesCard contactId={contact.id} notes={data.notes} />
    </>
  )
}

function PreviousConversations({
  items,
  onOpen,
  contactId,
}: {
  items: NonNullable<ReturnType<typeof useContactDetail>["data"]>["conversations"]
  onOpen: (number: number) => void
  contactId: string
}) {
  const [expanded, setExpanded] = useState(false)
  const now = useNow()
  const shown = expanded ? items : items.slice(0, 3)
  return (
    <section className={cn(card, "px-[18px] pt-[15px] pb-3")}>
      <div className="flex items-center justify-between">
        <h3 className="text-[16.5px] font-bold tracking-[-0.01em] text-desk-ink">Previous conversations</h3>
        {items.length > 3 ? (
          <button type="button" className={linkButton} onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
            {expanded ? "Show less" : "View all"}
            <IconArrowRight className={cn("size-3.5 transition-transform", expanded && "-rotate-90")} stroke={2.25} />
          </button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-[13px] text-desk-ink-3">This is their first conversation.</p>
      ) : (
        <ul className="mt-2">
          {shown.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => onOpen(item.number)} className="flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-desk-subtle/70">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-desk-subtle">
                  <ChannelIcon channel={item.channel} colored className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] text-[#0d1021] dark:text-desk-ink">{item.subject || item.lastMessagePreview || `Conversation #${item.number}`}</span>
                  <span className="block text-[11.5px] text-desk-ink-3">
                    #{item.number} · {STATUS_NAMES[item.status]}
                  </span>
                </span>
                <span className="shrink-0 text-[12px] text-[#707ba1] dark:text-desk-ink-3">{now ? formatRelative(item.lastMessageAt, now) : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/customers/${contactId}`} className={cn(linkButton, "mt-1")}>
        Open profile <IconExternalLink className="size-3.5" />
      </Link>
    </section>
  )
}

export function DuplicateNotice({ contactId, duplicates }: { contactId: string; duplicates: { id: string; name: string; email: string | null; phone: string | null }[] }) {
  const client = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  return (
    <div className="mx-[18px] mt-3 rounded-lg border border-[#c9dcfd] bg-[#eef4ff] px-3 py-2.5 text-[12.5px] text-[#1f3a7a] dark:border-blue-400/25 dark:bg-blue-400/10 dark:text-blue-200">
      {duplicates.map((duplicate) => (
        <div key={duplicate.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1">
            Another customer, <strong>{duplicate.name}</strong>, has the same {duplicate.email ? "email" : "phone"}.
          </span>
          <button
            type="button"
            disabled={busy !== null}
            onClick={async () => {
              setBusy(duplicate.id)
              try {
                await api.post(`/api/app/contacts/${contactId}/merge`, { duplicateId: duplicate.id })
                toast(`Merged ${duplicate.name} into this customer`)
                void client.invalidateQueries({ queryKey: keys.contact(contactId) })
              } catch (error) {
                toast(errorMessage(error), { tone: "error" })
              } finally {
                setBusy(null)
              }
            }}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            {busy === duplicate.id ? "Merging…" : "Merge"}
          </button>
        </div>
      ))}
    </div>
  )
}

/** The customer's ID in your systems and their custom fields, as a small key/value list. */
export function ContactFields({ contact, className }: { contact: ContactDTO; className?: string }) {
  const rows = [...(contact.identifier ? [["Customer ID", contact.identifier] as const] : []), ...Object.entries(contact.customAttributes)]
  if (!rows.length) return null
  return (
    <dl className={cn("grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12.5px]", className)}>
      {rows.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-desk-ink-3">{key}</dt>
          <dd className="truncate text-desk-ink" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function EditContactDialog({ contact, trigger }: { contact: ContactDTO; trigger?: React.ReactNode }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState({ name: "", email: "", phone: "", company: "", location: "", identifier: "" })
  const [attributes, setAttributes] = useState<Array<{ key: string; value: string }>>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  function openDialog(next: boolean) {
    setOpen(next)
    if (next) {
      setValues({ name: contact.name, email: contact.email ?? "", phone: contact.phone ?? "", company: contact.company, location: contact.location, identifier: contact.identifier ?? "" })
      setAttributes(Object.entries(contact.customAttributes).map(([key, value]) => ({ key, value })))
      setErrors({})
    }
  }

  async function save() {
    setSaving(true)
    setErrors({})
    try {
      await api.patch(`/api/app/contacts/${contact.id}`, {
        ...values,
        email: values.email.trim() || null,
        phone: values.phone.trim() || null,
        identifier: values.identifier.trim() || null,
        customAttributes: Object.fromEntries(attributes.filter((row) => row.key.trim()).map((row) => [row.key.trim(), row.value])),
      })
      setOpen(false)
      toast("Customer updated")
    } catch (error) {
      if (error instanceof ApiError && error.fields) setErrors(error.fields)
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setSaving(false)
    }
  }

  async function toggleBlock() {
    try {
      await api.patch(`/api/app/contacts/${contact.id}`, { blocked: !contact.blocked })
      setOpen(false)
      toast(contact.blocked ? "Unblocked" : "Blocked. Their messages are kept, but won't open a conversation or notify anyone")
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    }
  }

  const field = (key: keyof typeof values, label: string, type = "text", hint?: string) => (
    <label className="grid gap-1.5">
      <span className="text-[12.5px] font-medium text-desk-ink-2">{label}</span>
      <Input type={type} value={values[key]} onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))} aria-invalid={Boolean(errors[key])} />
      {errors[key] ? <span className="text-xs text-destructive">{errors[key]}</span> : hint ? <span className="text-[11.5px] text-desk-ink-3">{hint}</span> : null}
    </label>
  )

  return (
    <>
      {trigger ? (
        <span onClick={() => openDialog(true)}>{trigger}</span>
      ) : (
        <button type="button" onClick={() => openDialog(true)} aria-label="Edit customer" className="ml-auto inline-flex size-7 shrink-0 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink">
          <IconPencil className="size-4" />
        </button>
      )}
      <Dialog open={open} onOpenChange={openDialog}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Edit customer</DialogTitle>
            <DialogDescription>Changes show up for your whole team straight away.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            {field("name", "Name")}
            <div className="grid grid-cols-2 gap-3">
              {field("email", "Email", "email")}
              {field("phone", "Phone", "tel")}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {field("company", "Company")}
              {field("location", "Location")}
            </div>
            {field("identifier", "Customer ID", "text", "Their id in your shop or app, if you have one. Used to match imports and logged-in website visitors.")}
            <div className="grid gap-1.5">
              <span className="text-[12.5px] font-medium text-desk-ink-2">Custom fields</span>
              {attributes.map((row, index) => (
                <div key={index} className="flex gap-2">
                  <Input
                    placeholder="Field (e.g. Plan)"
                    value={row.key}
                    onChange={(event) => setAttributes((list) => list.map((item, position) => (position === index ? { ...item, key: event.target.value } : item)))}
                    className="w-2/5"
                  />
                  <Input
                    placeholder="Value"
                    value={row.value}
                    onChange={(event) => setAttributes((list) => list.map((item, position) => (position === index ? { ...item, value: event.target.value } : item)))}
                  />
                  <button
                    type="button"
                    aria-label="Remove field"
                    onClick={() => setAttributes((list) => list.filter((_, position) => position !== index))}
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle"
                  >
                    <IconTrash className="size-4" />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setAttributes((list) => [...list, { key: "", value: "" }])} className={cn(linkButton, "justify-self-start")}>
                Add a field
              </button>
            </div>
          </div>
          <DialogFooter className="-mx-5 -mb-5 items-center p-4 sm:justify-between">
            <button type="button" onClick={() => void toggleBlock()} className="text-[13px] font-medium text-[#c42b24] hover:underline dark:text-red-300">
              {contact.blocked ? "Unblock customer" : "Block customer"}
            </button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => void save()} disabled={saving} className="bg-brand-400 text-brand-950 hover:bg-brand-300">
                {saving ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Save
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function LabelsCard({ conversation }: { conversation: ConversationDTO }) {
  const desk = useDesk()
  const actions = useConversationActions()
  const labels = conversation.labelIds.map((id) => desk.labelsById.get(id)).filter((label) => label !== undefined)
  return (
    <section className={cn(card, "px-[18px] pt-3.5 pb-4")}>
      <div className="flex items-center justify-between">
        <h3 className={cardTitle}>Labels</h3>
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex items-center gap-1.5 rounded-md px-1 text-[12.5px] font-medium text-[#203668] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-400/50 dark:text-desk-ink-2">
            <IconPencil className="size-3.5" stroke={1.75} />
            Edit
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Labels</DropdownMenuLabel>
              {desk.labels.length === 0 ? <p className="px-2 py-1.5 text-xs text-muted-foreground">No labels yet. Admins add them in Settings.</p> : null}
              {desk.labels.map((label) => (
                <DropdownMenuCheckboxItem
                  key={label.id}
                  checked={conversation.labelIds.includes(label.id)}
                  onCheckedChange={(checked) =>
                    void actions.setLabels(conversation, checked ? [...conversation.labelIds, label.id] : conversation.labelIds.filter((id) => id !== label.id))
                  }
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: label.color }} />
                  {label.name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {labels.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {labels.map((label) => (
            <LabelChip key={label.id} label={label} />
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-desk-ink-3">No labels yet.</p>
      )}
    </section>
  )
}

export function NotesCard({ contactId, notes }: { contactId: string; notes: NonNullable<ReturnType<typeof useContactDetail>["data"]>["notes"] }) {
  const client = useQueryClient()
  const desk = useDesk()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)

  async function save() {
    const body = draft.trim()
    if (!body) return
    setSaving(true)
    try {
      await api.post(`/api/app/contacts/${contactId}/notes`, { body })
      setDraft("")
      setAdding(false)
      void client.invalidateQueries({ queryKey: keys.contact(contactId) })
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={cn(card, "px-[18px] pt-3.5 pb-4")}>
      <div className="flex items-center justify-between">
        <h3 className={cardTitle}>Notes</h3>
        {!adding ? (
          <button type="button" className={linkButton} onClick={() => setAdding(true)}>
            Add note
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {adding ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <Textarea
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void save()
                if (event.key === "Escape") setAdding(false)
              }}
              placeholder="Notes about this customer, for your team only. They stay with the customer across conversations."
              className="min-h-20 text-[13px]"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!draft.trim() || saving} className="bg-brand-400 text-brand-950 hover:bg-brand-300">
                Save note
              </Button>
            </div>
          </form>
        ) : null}
        {notes.map((note) => (
          <article key={note.id} className="group rounded-[10px] bg-brand-200 px-4 pt-[13px] pb-3 dark:bg-brand-400/12">
            <p className="text-[13px] leading-[18px] whitespace-pre-line text-[#080b13] dark:text-[#f3e3c3]">{note.body}</p>
            <p className="mt-2.5 flex items-center gap-1 text-[11px] text-[#3c495b] dark:text-brand-300/70">
              <span className="min-w-0 flex-1 truncate">
                Added by {note.author?.name.split(" ")[0] ?? "a former teammate"} • {formatDateTime(note.createdAt)}
              </span>
              {note.author?.id === desk.me.id || desk.isAdmin ? (
                <button
                  type="button"
                  aria-label="Delete note"
                  onClick={async () => {
                    try {
                      await api.delete(`/api/app/contacts/${contactId}/notes/${note.id}`)
                      void client.invalidateQueries({ queryKey: keys.contact(contactId) })
                    } catch (error) {
                      toast(errorMessage(error), { tone: "error" })
                    }
                  }}
                  className="rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-black/5 focus:opacity-100"
                >
                  <IconTrash className="size-3.5" />
                </button>
              ) : null}
            </p>
          </article>
        ))}
        {notes.length === 0 && !adding ? <p className="text-[13px] text-desk-ink-3">No notes yet.</p> : null}
      </div>
    </section>
  )
}

function ValueMenu<T extends string>({
  value,
  label,
  options,
  onChange,
}: {
  value: T
  label: React.ReactNode
  options: Array<{ value: T; label: React.ReactNode }>
  onChange: (value: T) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-mr-1.5 inline-flex h-7 max-w-full items-center gap-1.5 rounded-md px-1.5 text-[13px] font-medium text-desk-ink outline-none hover:bg-desk-subtle focus-visible:ring-2 focus-visible:ring-brand-400/50">
        <span className="min-w-0 truncate">{label}</span>
        <IconChevronDown className="size-3.5 shrink-0 text-desk-ink-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-52">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ConversationCard({ conversation }: { conversation: ConversationDTO }) {
  const desk = useDesk()
  const actions = useConversationActions()
  const inbox = desk.inboxesById.get(conversation.inboxId)
  const assignee = conversation.assigneeId ? desk.agentsById.get(conversation.assigneeId) : null
  const meta = conversation.meta as { pageUrl?: string; pageTitle?: string; browser?: string; referrer?: string; outbound?: boolean }
  const firstResponse = conversation.firstReplyAt && !meta.outbound ? (new Date(conversation.firstReplyAt).getTime() - new Date(conversation.createdAt).getTime()) / 1000 : null

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: "Status",
      value: (
        <ValueMenu
          value={conversation.status}
          label={<StatusPill status={conversation.status} />}
          options={(["open", "pending", "resolved"] as ConversationStatus[]).map((status) => ({ value: status, label: STATUS_NAMES[status] }))}
          onChange={(status) => void actions.update(conversation, { status }, { message: `Marked as ${STATUS_NAMES[status].toLowerCase()}` })}
        />
      ),
    },
    {
      label: "Priority",
      value: (
        <ValueMenu
          value={conversation.priority}
          label={
            <span className="inline-flex items-center gap-1.5">
              <PriorityIcon priority={conversation.priority} />
              {PRIORITY_NAMES[conversation.priority]}
            </span>
          }
          options={[...PRIORITIES].reverse().map((priority) => ({ value: priority, label: PRIORITY_NAMES[priority] }))}
          onChange={(priority: Priority) => void actions.update(conversation, { priority })}
        />
      ),
    },
    {
      label: "Assignee",
      value: (
        <ValueMenu
          value={conversation.assigneeId ?? "none"}
          label={
            assignee ? (
              <span className="inline-flex items-center gap-2">
                <AgentAvatar agent={assignee} size={20} />
                {assignee.id === desk.me.id ? "You" : assignee.name}
              </span>
            ) : (
              <span className="text-desk-ink-3">Unassigned</span>
            )
          }
          options={[
            ...desk.agents
              .filter((agent) => agent.role === "admin" || inbox?.memberIds.includes(agent.id))
              .map((agent) => ({ value: agent.id, label: agent.id === desk.me.id ? `${agent.name} (you)` : agent.name })),
            { value: "none", label: "Unassigned" },
          ]}
          onChange={(value) => void actions.update(conversation, { assigneeId: value === "none" ? null : value })}
        />
      ),
    },
    ...(desk.teams.length
      ? [
          {
            label: "Team",
            value: (
              <ValueMenu
                value={conversation.teamId ?? "none"}
                label={conversation.teamId ? (desk.teamsById.get(conversation.teamId)?.name ?? "Team") : <span className="text-desk-ink-3">None</span>}
                options={[...desk.teams.map((team) => ({ value: team.id, label: team.name })), { value: "none", label: "No team" }]}
                onChange={(value) => void actions.update(conversation, { teamId: value === "none" ? null : value })}
              />
            ),
          },
        ]
      : []),
    {
      label: "Inbox",
      value: (
        <span className="inline-flex items-center gap-1.5">
          <ChannelIcon channel={conversation.channel} colored className="size-3.5" />
          {inbox?.name ?? CHANNEL_NAMES[conversation.channel]}
        </span>
      ),
    },
    { label: meta.outbound ? "Started by us" : "Started", value: formatDateTime(conversation.createdAt) },
    { label: "First response", value: firstResponse === null ? (meta.outbound ? "—" : <span className="text-desk-ink-3">Waiting</span>) : formatDuration(firstResponse) },
    ...(conversation.slaDueAt && conversation.status !== "resolved" ? [{ label: "SLA", value: <SlaChip dueAt={conversation.slaDueAt} /> }] : []),
    ...(conversation.status === "snoozed"
      ? [{ label: "Snoozed", value: conversation.snoozedUntil ? `Until ${formatDateTime(conversation.snoozedUntil)}` : "Until they reply" }]
      : []),
    ...(conversation.resolvedAt && conversation.status === "resolved" ? [{ label: "Resolved", value: formatDateTime(conversation.resolvedAt) }] : []),
    ...(meta.pageUrl
      ? [
          {
            label: "Page",
            value: (
              <a href={meta.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 text-[#1264d6] hover:underline dark:text-blue-400" title={meta.pageUrl}>
                <span className="truncate">{meta.pageTitle || new URL(meta.pageUrl).pathname}</span>
                <IconExternalLink className="size-3.5 shrink-0" />
              </a>
            ),
          },
        ]
      : []),
    ...(meta.browser ? [{ label: "Browser", value: meta.browser }] : []),
    ...(conversation.csat ? [{ label: "Rating", value: `${conversation.csat.rating}/5${conversation.csat.comment ? ` · “${conversation.csat.comment}”` : ""}` }] : []),
  ]

  return (
    <section className={cn(card, "rounded-t-none border-t-0 px-[18px] pt-5 pb-[18px] shadow-none")}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16.5px] font-bold tracking-[-0.01em] text-desk-ink">Conversation #{conversation.number}</h2>
      </div>
      {conversation.subject ? <p className="mt-1 truncate text-[13px] text-desk-ink-2">{conversation.subject}</p> : null}
      <dl className="mt-3 divide-y divide-desk-line border-y border-desk-line">
        {rows.map((row) => (
          <div key={row.label} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
            <dt className="shrink-0 text-[12.5px] text-desk-ink-3">{row.label}</dt>
            <dd className="min-w-0 truncate text-right text-[13px] font-medium text-desk-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex gap-2">
        {conversation.status === "resolved" ? (
          <Button variant="outline" className="h-9 flex-1 rounded-[10px]" onClick={() => void actions.update(conversation, { status: "open" }, { message: "Reopened" })}>
            Reopen
          </Button>
        ) : (
          <Button
            className="h-9 flex-1 rounded-[10px] bg-brand-400 text-brand-950 hover:bg-brand-300"
            onClick={() => void actions.update(conversation, { status: "resolved" }, { message: `Resolved #${conversation.number}`, undo: { status: conversation.status } })}
          >
            Mark as resolved
          </Button>
        )}
      </div>
    </section>
  )
}
