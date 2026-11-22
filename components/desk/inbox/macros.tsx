"use client"

import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { IconBolt, IconLoader2, IconSearch, IconSettings } from "@tabler/icons-react"

import type { MacroDTO } from "@/lib/shared/dto"
import { describeActionsSentence, type Lookups } from "@/lib/client/actions-text"
import { api, errorMessage } from "@/lib/client/api"
import { keys, useDesk } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

interface RunResult {
  conversationId: string
  number: number
  failed: { action: string; error: string }[]
}

export function useMacroLookups(): Lookups {
  const desk = useDesk()
  return useMemo(() => ({ agents: desk.agents, teams: desk.teams, labels: desk.labels, inboxes: desk.inboxes, slaPolicies: desk.slaPolicies }), [desk])
}

/** Runs a macro and says how it went; the conversations update live as the actions land. */
export function useRunMacro() {
  const toast = useToast()
  const client = useQueryClient()
  return async (macro: MacroDTO, conversationIds: string[]) => {
    try {
      const { results } = await api.post<{ results: RunResult[] }>(`/api/app/macros/${macro.id}/run`, { conversationIds })
      for (const result of results) {
        void client.invalidateQueries({ queryKey: keys.conversation(result.conversationId) })
        void client.invalidateQueries({ queryKey: keys.messages(result.conversationId) })
      }
      void client.invalidateQueries({ queryKey: ["conversations"] })
      const failures = results.flatMap((result) => result.failed.map((failure) => ({ ...failure, number: result.number })))
      if (!failures.length) {
        toast(results.length > 1 ? `Ran “${macro.name}” on ${results.length} conversations` : `Ran “${macro.name}”`)
      } else {
        const first = failures[0]
        const where = results.length > 1 ? ` on #${first.number}` : ""
        toast(`“${macro.name}” ran, but “${first.action}” didn't work${where}: ${first.error}`, { tone: "error", duration: 9000 })
      }
      return true
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
      return false
    }
  }
}

/** The ⚡ button in the conversation header (Chatwoot's macros panel, Zendesk's "Apply macro"). */
export function MacroButton({ conversationId, className }: { conversationId: string; className?: string }) {
  const desk = useDesk()
  const lookups = useMacroLookups()
  const runMacro = useRunMacro()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [running, setRunning] = useState<string | null>(null)
  const needle = q.trim().toLowerCase()
  const shown = desk.macros.filter((macro) => !needle || macro.name.toLowerCase().includes(needle))
  const groups = [
    { title: "Shared", items: shown.filter((macro) => macro.visibility === "shared") },
    { title: "Yours", items: shown.filter((macro) => macro.visibility === "personal") },
  ].filter((group) => group.items.length)

  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        setOpen(value)
        if (!value) setQ("")
      }}
    >
      <PopoverTrigger className={className} aria-label="Run a macro" title="Run a macro">
        <IconBolt stroke={1.75} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] gap-0 p-0">
        <div className="border-b border-desk-line px-3 py-2.5">
          <p className="text-[13px] font-semibold text-desk-ink">Run a macro</p>
          <p className="text-[12px] text-desk-ink-3">Does every step below in one go.</p>
        </div>
        {desk.macros.length > 5 ? (
          <div className="flex items-center gap-2 border-b border-desk-line px-3 py-2">
            <IconSearch className="size-4 shrink-0 text-desk-ink-3" />
            <input
              autoFocus
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Find a macro"
              aria-label="Find a macro"
              className="h-7 min-w-0 flex-1 bg-transparent text-[13.5px] text-desk-ink outline-none placeholder:text-desk-ink-4"
            />
          </div>
        ) : null}
        <div className="max-h-80 overflow-y-auto p-1">
          {groups.map((group) => (
            <div key={group.title} role="group" aria-label={`${group.title} macros`}>
              <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.05em] text-desk-ink-3 uppercase">{group.title}</p>
              {group.items.map((macro) => (
                <button
                  key={macro.id}
                  type="button"
                  disabled={Boolean(running)}
                  onClick={async () => {
                    setRunning(macro.id)
                    const done = await runMacro(macro, [conversationId])
                    setRunning(null)
                    if (done) setOpen(false)
                  }}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-desk-subtle disabled:opacity-60"
                >
                  {running === macro.id ? (
                    <IconLoader2 className="mt-0.5 size-4 shrink-0 animate-spin text-desk-ink-3" />
                  ) : (
                    <IconBolt className="mt-0.5 size-4 shrink-0 text-[#a8700f] dark:text-brand-300" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium text-desk-ink">{macro.name}</span>
                    <span className="line-clamp-2 block text-[12px] text-desk-ink-3">{describeActionsSentence(macro.actions, lookups)}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
          {desk.macros.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-desk-ink-3">No macros yet. Make one for things you do again and again, like sending a refund reply and closing the chat.</p>
          ) : groups.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-desk-ink-3">No macro matches “{q}”.</p>
          ) : null}
        </div>
        <Link href="/settings/macros" onClick={() => setOpen(false)} className={cn("flex items-center gap-2 border-t border-desk-line px-3 py-2.5 text-[13px] font-medium text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink")}>
          <IconSettings className="size-4" />
          {desk.macros.length ? "Manage macros" : "Create a macro"}
        </Link>
      </PopoverContent>
    </Popover>
  )
}
