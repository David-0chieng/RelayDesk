"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { IconBolt, IconLoader2, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react"

import type { MacroDTO } from "@/lib/shared/dto"
import { describeActionsSentence, type Lookups } from "@/lib/client/actions-text"
import { api } from "@/lib/client/api"
import { keys } from "@/lib/client/desk-data"
import { formatRelative } from "@/lib/client/format"
import { useNow } from "@/components/desk/parts"
import { ActionsEditor } from "@/components/desk/settings/automation-settings"
import { ConfirmButton, EmptyState, Field, inputClass, primaryButton, SettingsCard, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const blank = (): MacroDTO => ({ id: "", name: "", visibility: "personal", actions: [{ type: "send_message", params: [] }], ownerId: null, runCount: 0, lastRunAt: null })

export function MacroSettings({ macros, lookups, meId, isAdmin }: { macros: MacroDTO[]; lookups: Lookups; meId: string; isAdmin: boolean }) {
  const action = useAction()
  const client = useQueryClient()
  const now = useNow()
  const [editing, setEditing] = useState<MacroDTO | null>(null)
  const canEdit = (macro: MacroDTO) => (macro.visibility === "shared" ? isAdmin : macro.ownerId === meId)
  const groups = [
    { title: "Shared with the team", hint: isAdmin ? "Everyone can run these. Only admins can change them." : "Everyone can run these. Admins look after them.", items: macros.filter((macro) => macro.visibility === "shared") },
    { title: "Only you", hint: "Your own shortcuts. Nobody else sees them.", items: macros.filter((macro) => macro.visibility === "personal") },
  ]

  return (
    <>
      <SettingsCard
        title="Macros"
        description="Do several things in one click: send a reply, add labels, assign and close. Run them from the ⚡ button on any conversation, or on several at once from the list."
        actions={
          <Button type="button" onClick={() => setEditing(blank())} className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}>
            <IconPlus className="size-4" />
            New macro
          </Button>
        }
        bodyClassName={macros.length ? "p-0" : undefined}
      >
        {macros.length === 0 ? (
          <EmptyState
            title="No macros yet"
            body="For example, “Refund approved”: send the refund message, add the Refund label and resolve the conversation, all in one click."
          />
        ) : (
          <div className="divide-y divide-desk-line">
            {groups
              .filter((group) => group.items.length)
              .map((group) => (
                <section key={group.title} aria-label={group.title}>
                  <div className="bg-desk-subtle/60 px-5 py-2">
                    <h3 className="text-[12px] font-semibold tracking-[0.04em] text-desk-ink-2 uppercase">{group.title}</h3>
                    <p className="text-[12px] text-desk-ink-3">{group.hint}</p>
                  </div>
                  <ul className="divide-y divide-desk-line">
                    {group.items.map((macro) => (
                      <li key={macro.id} className="flex items-start gap-4 px-5 py-4">
                        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-[#a8700f] dark:bg-brand-400/15 dark:text-brand-300">
                          <IconBolt className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-desk-ink">{macro.name}</span>
                          <span className="mt-0.5 block text-[12.5px] leading-relaxed text-desk-ink-2">{describeActionsSentence(macro.actions, lookups)}.</span>
                          <span className="mt-1 block text-[11.5px] text-desk-ink-3">
                            {macro.runCount
                              ? `Used ${macro.runCount} ${macro.runCount === 1 ? "time" : "times"}${macro.lastRunAt && now ? `, last ${formatRelative(macro.lastRunAt, now)}` : ""}`
                              : "Not used yet"}
                          </span>
                        </span>
                        {canEdit(macro) ? (
                          <>
                            <button
                              type="button"
                              aria-label={`Edit ${macro.name}`}
                              onClick={() => setEditing(macro)}
                              className="inline-flex size-8 items-center justify-center rounded-md text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink"
                            >
                              <IconPencil className="size-4" />
                            </button>
                            <ConfirmButton
                              variant="icon"
                              label={<IconTrash className="size-4" />}
                              title={`Delete “${macro.name}”?`}
                              description={macro.visibility === "shared" ? "It disappears for everyone on the team." : "Conversations it already changed stay as they are."}
                              onConfirm={async () => {
                                await action.run(() => api.delete(`/api/app/macros/${macro.id}`), { success: "Macro deleted" })
                                void client.invalidateQueries({ queryKey: keys.bootstrap })
                              }}
                            />
                          </>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
          </div>
        )}
      </SettingsCard>
      {editing ? <MacroBuilder key={editing.id || "new"} macro={editing} lookups={lookups} isAdmin={isAdmin} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

function MacroBuilder({ macro, lookups, isAdmin, onClose }: { macro: MacroDTO; lookups: Lookups; isAdmin: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState(macro)
  const { run, pending, fields } = useAction()
  const client = useQueryClient()

  async function save() {
    const body = { name: draft.name, visibility: draft.visibility, actions: draft.actions }
    const done = await run(() => (draft.id ? api.patch(`/api/app/macros/${draft.id}`, body) : api.post("/api/app/macros", body)), { success: "Macro saved" })
    if (done) {
      void client.invalidateQueries({ queryKey: keys.bootstrap })
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-desk-line px-5 pt-4 pb-3">
          <DialogTitle className="text-base">{draft.id ? "Edit macro" : "New macro"}</DialogTitle>
          <DialogDescription>The actions run in this order, as whoever runs the macro.</DialogDescription>
        </DialogHeader>
        <form
          id="macro-form"
          className="max-h-[calc(92dvh-150px)] space-y-6 overflow-y-auto px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <Field label="Name" error={fields.name}>
            <input className={inputClass} required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Refund approved" autoFocus />
          </Field>

          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-desk-ink">Who can use it</legend>
            {isAdmin ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    { value: "personal", title: "Only me", hint: "A shortcut for your own work." },
                    { value: "shared", title: "Everyone on the team", hint: "Admins can change it; everyone can run it." },
                  ] as const
                ).map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      "flex cursor-pointer items-start gap-2.5 rounded-lg border p-3",
                      draft.visibility === option.value ? "border-brand-400 bg-brand-100/60 dark:bg-brand-400/10" : "border-desk-line hover:bg-desk-subtle"
                    )}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      value={option.value}
                      checked={draft.visibility === option.value}
                      onChange={() => setDraft({ ...draft, visibility: option.value })}
                      className="mt-1 accent-[#f2a428]"
                    />
                    <span>
                      <span className="block text-[13.5px] font-medium text-desk-ink">{option.title}</span>
                      <span className="block text-[12px] text-desk-ink-3">{option.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-desk-ink-3">Only you can use your macros. Ask an admin if one would help the whole team.</p>
            )}
          </fieldset>

          <section>
            <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-desk-ink-3 uppercase">Actions</h3>
            <ActionsEditor actions={draft.actions} onChange={(actions) => setDraft({ ...draft, actions })} lookups={lookups} forMacro />
          </section>
        </form>
        <DialogFooter className="m-0 border-t border-desk-line p-4">
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="macro-form" disabled={pending} className={primaryButton}>
            {pending ? <IconLoader2 className="size-4 animate-spin" /> : null}
            Save macro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
