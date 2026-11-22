"use client"

import { useState } from "react"
import { IconLoader2, IconPencil, IconPin, IconPlus, IconTrash } from "@tabler/icons-react"

import type { Role } from "@/lib/shared/types"
import { api } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { formatRelative } from "@/lib/client/format"
import { AgentAvatar, LabelChip, PresenceDot, useNow } from "@/components/desk/parts"
import { ConfirmButton, CopyField, EmptyState, Field, inputClass, primaryButton, SettingsCard, textareaClass, Toggle, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/** A small "edit in a dialog" helper used by every list below. */
function EditDialog({
  open,
  onOpenChange,
  title,
  description,
  pending,
  submitLabel = "Save",
  onSubmit,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  pending: boolean
  submitLabel?: string
  onSubmit: () => void
  children: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          id="settings-edit"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit()
          }}
        >
          {children}
        </form>
        <DialogFooter className="-mx-5 -mb-5 p-4">
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="settings-edit" disabled={pending} className={primaryButton}>
            {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const addButton = (label: string, onClick: () => void) => (
  <Button type="button" onClick={onClick} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
    <IconPlus className="size-4" />
    {label}
  </Button>
)

const iconButton = "inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"

/* ───────────── Team members ───────────── */

export interface MemberRow {
  id: string
  name: string
  email: string
  jobTitle: string
  avatarUrl: string | null
  role: Role
  availability: "online" | "busy" | "offline"
  lastSeenAt: string | null
}

export function TeamMembers({ meId, members, invites, systemMail }: { meId: string; members: MemberRow[]; invites: { id: string; email: string; role: Role; expiresAt: string }[]; systemMail: boolean }) {
  const now = useNow()
  const action = useAction()
  const demo = useDesk().workspace.demo
  const [inviteOpen, setInviteOpen] = useState(false)
  const [invite, setInvite] = useState({ email: "", role: "agent" as Role })
  const [link, setLink] = useState<{ title: string; url: string; note: string } | null>(null)

  return (
    <>
      <SettingsCard
        title="Team members"
        description={
          demo
            ? "Everyone who can sign in and answer conversations. The demo's team is fixed, so invites, roles and removals are turned off."
            : "Everyone who can sign in and answer conversations. Admins can change settings; agents can't."
        }
        actions={
          demo
            ? null
            : addButton("Invite people", () => {
                setInvite({ email: "", role: "agent" })
                setInviteOpen(true)
              })
        }
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-desk-line">
          {members.map((member) => {
            const online = Boolean(member.lastSeenAt && now && now - new Date(member.lastSeenAt).getTime() < 90_000)
            return (
              <li key={member.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="relative">
                  <AgentAvatar agent={member} size={38} />
                  <PresenceDot availability={member.availability} online={online} className="absolute right-0 bottom-0 ring-2 ring-desk-surface" size={10} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-desk-ink">
                    {member.name}
                    {member.id === meId ? <span className="font-normal text-desk-ink-3"> (you)</span> : null}
                  </span>
                  <span className="block truncate text-[12.5px] text-desk-ink-3">
                    {member.email}
                    {member.jobTitle ? ` · ${member.jobTitle}` : ""} ·{" "}
                    {online ? (member.availability === "online" ? "Online" : member.availability === "busy" ? "Busy" : "Offline") : member.lastSeenAt && now ? `Seen ${formatRelative(member.lastSeenAt, now)}` : "Not seen yet"}
                  </span>
                </span>
                <select
                  aria-label={`Role for ${member.name}`}
                  value={member.role}
                  disabled={member.id === meId || action.pending || demo}
                  onChange={(event) => void action.run(() => api.patch(`/api/app/members/${member.id}`, { role: event.target.value }), { success: "Role updated" })}
                  className={cn(inputClass, "h-9 w-[110px]")}
                >
                  <option value="agent">Agent</option>
                  <option value="admin">Admin</option>
                </select>
                {member.id !== meId && !demo ? (
                  <>
                    <button
                      type="button"
                      className="text-[12.5px] font-medium text-desk-ink-2 hover:text-desk-ink hover:underline"
                      onClick={async () => {
                        const result = await action.run(() => api.post<{ link: string }>(`/api/app/members/${member.id}/reset-link`), { refresh: false })
                        if (result) setLink({ title: `Password reset link for ${member.name}`, url: result.link, note: "Send this to them directly. It works once and expires in an hour." })
                      }}
                    >
                      Reset password
                    </button>
                    <ConfirmButton
                      variant="icon"
                      label={<IconTrash className="size-4" />}
                      title={`Remove ${member.name}?`}
                      description="They lose access to this workspace straight away. Their open conversations go back to Unassigned."
                      confirmLabel="Remove"
                      onConfirm={() => action.run(() => api.delete(`/api/app/members/${member.id}`), { success: `${member.name} removed` })}
                    />
                  </>
                ) : null}
              </li>
            )
          })}
        </ul>
      </SettingsCard>

      {invites.length ? (
        <SettingsCard title="Pending invites" description="Links expire after 7 days." bodyClassName="p-0">
          <ul className="divide-y divide-desk-line">
            {invites.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-5 py-3">
                <span className="min-w-0 flex-1 truncate text-[14px] text-desk-ink">{item.email}</span>
                <span className="text-[12.5px] text-desk-ink-3 capitalize">{item.role}</span>
                <ConfirmButton label="Revoke" title="Revoke this invite?" description="The link stops working." confirmLabel="Revoke" onConfirm={() => action.run(() => api.delete(`/api/app/invites/${item.id}`), { success: "Invite revoked" })} />
              </li>
            ))}
          </ul>
        </SettingsCard>
      ) : null}

      <EditDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        title="Invite a teammate"
        description={systemMail ? "We'll email them a link to join. You'll also get the link to share yourself." : "You'll get a link to send them (outgoing email isn't set up on this server)."}
        pending={action.pending}
        submitLabel="Create invite"
        onSubmit={async () => {
          const result = await action.run(() => api.post<{ link: string; emailed: boolean }>("/api/app/invites", invite), { success: "Invite created" })
          if (result) {
            setInviteOpen(false)
            setLink({ title: `Invite for ${invite.email}`, url: result.link, note: result.emailed ? "We emailed it to them. You can also share it yourself." : "Send this link to them. It works once and expires in 7 days." })
          }
        }}
      >
        <Field label="Email" error={action.fields.email}>
          <input className={inputClass} type="email" required value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} placeholder="teammate@yourcompany.com" autoFocus />
        </Field>
        <Field label="Role">
          <select className={inputClass} value={invite.role} onChange={(event) => setInvite({ ...invite, role: event.target.value as Role })}>
            <option value="agent">Agent: answers conversations in their inboxes</option>
            <option value="admin">Admin: also manages settings, inboxes and people</option>
          </select>
        </Field>
      </EditDialog>

      <Dialog open={Boolean(link)} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent className="gap-4 p-5 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">{link?.title}</DialogTitle>
            <DialogDescription>{link?.note}</DialogDescription>
          </DialogHeader>
          {link ? <CopyField value={link.url} /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

/* ───────────── Teams ───────────── */

export interface TeamRow {
  id: string
  name: string
  description: string
  autoAssign: boolean
  memberIds: string[]
}

export function TeamsSettings({ teams, agents }: { teams: TeamRow[]; agents: { id: string; name: string; avatarUrl: string | null }[] }) {
  const action = useAction()
  const [editing, setEditing] = useState<TeamRow | null>(null)
  const [open, setOpen] = useState(false)
  const blank: TeamRow = { id: "", name: "", description: "", autoAssign: true, memberIds: [] }
  const agentsById = new Map(agents.map((agent) => [agent.id, agent]))

  return (
    <>
      <SettingsCard
        title="Teams"
        description="Groups like Billing or Technical. Route inboxes or conversations to a team; auto-assignment then picks someone from it."
        actions={addButton("New team", () => {
          setEditing(blank)
          setOpen(true)
        })}
        bodyClassName={teams.length ? "p-0" : undefined}
      >
        {teams.length === 0 ? (
          <EmptyState title="No teams yet" body="Teams are optional. They help once more than a few people answer conversations." />
        ) : (
          <ul className="divide-y divide-desk-line">
            {teams.map((team) => (
              <li key={team.id} className="flex items-center gap-4 px-5 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold text-desk-ink">{team.name}</span>
                  <span className="block truncate text-[12.5px] text-desk-ink-3">{team.description || `${team.memberIds.length} ${team.memberIds.length === 1 ? "member" : "members"}`}</span>
                </span>
                <span className="hidden -space-x-2 sm:flex">
                  {team.memberIds.slice(0, 5).map((id) => {
                    const agent = agentsById.get(id)
                    return agent ? (
                      <span key={id} className="rounded-full ring-2 ring-desk-surface">
                        <AgentAvatar agent={agent} size={26} />
                      </span>
                    ) : null
                  })}
                </span>
                <button
                  type="button"
                  aria-label={`Edit ${team.name}`}
                  className={iconButton}
                  onClick={() => {
                    setEditing(team)
                    setOpen(true)
                  }}
                >
                  <IconPencil className="size-4" />
                </button>
                <ConfirmButton
                  variant="icon"
                  label={<IconTrash className="size-4" />}
                  title={`Delete ${team.name}?`}
                  description="Conversations keep their messages but lose the team."
                  onConfirm={() => action.run(() => api.delete(`/api/app/teams/${team.id}`), { success: "Team deleted" })}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
      {editing ? (
        <EditDialog
          open={open}
          onOpenChange={setOpen}
          title={editing.id ? `Edit ${editing.name}` : "New team"}
          pending={action.pending}
          onSubmit={async () => {
            const body = { name: editing.name, description: editing.description, autoAssign: editing.autoAssign, memberIds: editing.memberIds }
            const done = await action.run(() => (editing.id ? api.patch(`/api/app/teams/${editing.id}`, body) : api.post("/api/app/teams", body)), { success: "Team saved" })
            if (done) setOpen(false)
          }}
        >
          <Field label="Name" error={action.fields.name}>
            <input className={inputClass} required value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Billing" autoFocus />
          </Field>
          <Field label="Description" optional>
            <input className={inputClass} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} placeholder="Refunds, invoices and payment problems" />
          </Field>
          <Toggle
            checked={editing.autoAssign}
            onChange={(autoAssign) => setEditing({ ...editing, autoAssign })}
            label="Assign this team's conversations automatically"
            hint="Shares them out among the team's members who are online. When it's off, they wait unassigned in the team's view until someone takes them."
          />
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-desk-ink">Members</legend>
            <div className="grid max-h-56 gap-1.5 overflow-y-auto">
              {agents.map((agent) => (
                <label key={agent.id} className="flex items-center gap-3 rounded-lg px-1.5 py-1 hover:bg-desk-subtle">
                  <input
                    type="checkbox"
                    className="size-4 accent-[#f2a428]"
                    checked={editing.memberIds.includes(agent.id)}
                    onChange={(event) =>
                      setEditing({ ...editing, memberIds: event.target.checked ? [...editing.memberIds, agent.id] : editing.memberIds.filter((id) => id !== agent.id) })
                    }
                  />
                  <AgentAvatar agent={agent} size={24} />
                  <span className="text-[13.5px] text-desk-ink">{agent.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </EditDialog>
      ) : null}
    </>
  )
}

/* ───────────── Labels ───────────── */

const SWATCHES = ["#e5484d", "#f76b15", "#f2a428", "#30a46c", "#12a594", "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#64748b"]

export interface LabelRow {
  id: string
  name: string
  color: string
  description: string
  count: number
}

export function LabelsSettings({ labels }: { labels: LabelRow[] }) {
  const action = useAction()
  const [editing, setEditing] = useState<LabelRow | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      <SettingsCard
        title="Labels"
        description="Tag conversations by topic, like Billing, Bug or VIP. Everyone can add labels; they show in the sidebar for filtering."
        actions={addButton("New label", () => {
          setEditing({ id: "", name: "", color: SWATCHES[labels.length % SWATCHES.length], description: "", count: 0 })
          setOpen(true)
        })}
        bodyClassName={labels.length ? "p-0" : undefined}
      >
        {labels.length === 0 ? (
          <EmptyState title="No labels yet" body="Start with a few broad ones. You can rename or recolour them any time." />
        ) : (
          <ul className="divide-y divide-desk-line">
            {labels.map((label) => (
              <li key={label.id} className="flex items-center gap-4 px-5 py-3">
                <LabelChip label={label} />
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-desk-ink-3">{label.description}</span>
                <span className="shrink-0 text-[12.5px] text-desk-ink-3 tabular-nums">{label.count} open</span>
                <button
                  type="button"
                  aria-label={`Edit ${label.name}`}
                  className={iconButton}
                  onClick={() => {
                    setEditing(label)
                    setOpen(true)
                  }}
                >
                  <IconPencil className="size-4" />
                </button>
                <ConfirmButton
                  variant="icon"
                  label={<IconTrash className="size-4" />}
                  title={`Delete “${label.name}”?`}
                  description="It's removed from every conversation that has it."
                  onConfirm={() => action.run(() => api.delete(`/api/app/labels/${label.id}`), { success: "Label deleted" })}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
      {editing ? (
        <EditDialog
          open={open}
          onOpenChange={setOpen}
          title={editing.id ? "Edit label" : "New label"}
          pending={action.pending}
          onSubmit={async () => {
            const body = { name: editing.name, color: editing.color, description: editing.description }
            const done = await action.run(() => (editing.id ? api.patch(`/api/app/labels/${editing.id}`, body) : api.post("/api/app/labels", body)), { success: "Label saved" })
            if (done) setOpen(false)
          }}
        >
          <Field label="Name" error={action.fields.name}>
            <input className={inputClass} required maxLength={40} value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Billing" autoFocus />
          </Field>
          <Field label="Description" optional>
            <input className={inputClass} maxLength={200} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} placeholder="Invoices, refunds, payment issues" />
          </Field>
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-desk-ink">Colour</legend>
            <div className="flex flex-wrap items-center gap-2">
              {SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={swatch}
                  onClick={() => setEditing({ ...editing, color: swatch })}
                  className={cn("size-7 rounded-full ring-offset-2 ring-offset-desk-surface", editing.color === swatch && "ring-2 ring-desk-ink")}
                  style={{ backgroundColor: swatch }}
                />
              ))}
              <input type="color" value={editing.color} onChange={(event) => setEditing({ ...editing, color: event.target.value })} className="h-7 w-10 cursor-pointer rounded border border-desk-line bg-transparent" aria-label="Custom colour" />
            </div>
          </fieldset>
          <div>
            <span className="mb-1.5 block text-[12px] text-desk-ink-3">Preview</span>
            <LabelChip label={{ name: editing.name || "Label", color: editing.color }} />
          </div>
        </EditDialog>
      ) : null}
    </>
  )
}

/* ───────────── Saved replies ───────────── */

export interface CannedRow {
  id: string
  shortCode: string
  content: string
  pinned: boolean
}

const VARIABLES = ["{{contact.first_name}}", "{{contact.name}}", "{{contact.email}}", "{{agent.first_name}}", "{{conversation.id}}"]

export function CannedSettings({ items }: { items: CannedRow[] }) {
  const action = useAction()
  const [editing, setEditing] = useState<CannedRow | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const shown = items.filter((item) => !query || item.shortCode.includes(query.toLowerCase()) || item.content.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <SettingsCard
        title="Saved replies"
        description="Answers your team sends often. Type / in any reply to insert one; pinned replies also show as one-tap chips."
        actions={addButton("New reply", () => {
          setEditing({ id: "", shortCode: "", content: "", pinned: false })
          setOpen(true)
        })}
        bodyClassName={items.length ? "p-0" : undefined}
      >
        {items.length === 0 ? (
          <EmptyState title="No saved replies yet" body="Think of the three questions you answer most. Write those once here." />
        ) : (
          <>
            <div className="border-b border-desk-line px-5 py-3">
              <input className={cn(inputClass, "h-9 max-w-xs")} placeholder="Search saved replies" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <ul className="divide-y divide-desk-line">
              {shown.map((item) => (
                <li key={item.id} className="flex items-start gap-4 px-5 py-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[14px] font-semibold text-desk-ink">
                      /{item.shortCode}
                      {item.pinned ? <IconPin className="size-3.5 text-brand-600" aria-label="Pinned" /> : null}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[13px] whitespace-pre-line text-desk-ink-2">{item.content}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Edit /${item.shortCode}`}
                    className={iconButton}
                    onClick={() => {
                      setEditing(item)
                      setOpen(true)
                    }}
                  >
                    <IconPencil className="size-4" />
                  </button>
                  <ConfirmButton
                    variant="icon"
                    label={<IconTrash className="size-4" />}
                    title={`Delete /${item.shortCode}?`}
                    description="People won't be able to insert it any more."
                    onConfirm={() => action.run(() => api.delete(`/api/app/canned-responses/${item.id}`), { success: "Saved reply deleted" })}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </SettingsCard>
      {editing ? (
        <EditDialog
          open={open}
          onOpenChange={setOpen}
          title={editing.id ? `Edit /${editing.shortCode}` : "New saved reply"}
          pending={action.pending}
          onSubmit={async () => {
            const body = { shortCode: editing.shortCode, content: editing.content, pinned: editing.pinned }
            const done = await action.run(() => (editing.id ? api.patch(`/api/app/canned-responses/${editing.id}`, body) : api.post("/api/app/canned-responses", body)), {
              success: "Saved reply saved",
            })
            if (done) setOpen(false)
          }}
        >
          <Field label="Short code" hint="Type /code in a reply to find it." error={action.fields.shortCode}>
            <span className="flex items-center">
              <span className="inline-flex h-10 items-center rounded-l-lg border border-r-0 border-desk-line bg-desk-subtle px-3 text-desk-ink-3">/</span>
              <input
                className={cn(inputClass, "rounded-l-none")}
                required
                maxLength={40}
                value={editing.shortCode}
                onChange={(event) => setEditing({ ...editing, shortCode: event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "-") })}
                placeholder="refund-policy"
                autoFocus
              />
            </span>
          </Field>
          <Field label="Reply" error={action.fields.content}>
            <textarea className={textareaClass} rows={6} required maxLength={5000} value={editing.content} onChange={(event) => setEditing({ ...editing, content: event.target.value })} placeholder={"Hi {{contact.first_name | there}}, thanks for reaching out!"} />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {VARIABLES.map((variable) => (
              <button
                key={variable}
                type="button"
                onClick={() => setEditing({ ...editing, content: `${editing.content}${variable}` })}
                className="rounded-md bg-desk-subtle px-2 py-1 font-mono text-[11.5px] text-desk-ink-2 hover:bg-desk-line"
              >
                {variable}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-desk-ink-3">Add a fallback for when we don&apos;t know the value: {"{{contact.first_name | there}}"}.</p>
          <Toggle checked={editing.pinned} onChange={(pinned) => setEditing({ ...editing, pinned })} label="Pin under the reply box" hint="Up to three pinned replies show as quick chips." />
        </EditDialog>
      ) : null}
    </>
  )
}
