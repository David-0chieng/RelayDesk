"use client"

import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import { IconLoader2 } from "@tabler/icons-react"

import { leaveDemo, signInAsDemo } from "@/app/(auth)/actions"
import { useDesk } from "@/lib/client/desk-data"

const link = "rounded font-medium text-white outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-400/60 disabled:opacity-60"

/** A strip above the dashboard while you're in the shared demo workspace. */
export function DemoBanner() {
  const desk = useDesk()
  const [state, switchAccount] = useActionState(signInAsDemo, {})
  if (!desk.workspace.demo) return null
  const other = desk.isAdmin ? { role: "agent", label: "View as an agent" } : { role: "admin", label: "View as the admin" }
  return (
    <div role="region" aria-label="Demo workspace" className="flex h-9 shrink-0 items-center gap-3 border-b border-white/10 bg-desk-rail px-3 text-[12.5px] text-white/70 sm:px-5">
      <span className="shrink-0 rounded-full bg-brand-400 px-2 py-px text-[11px] font-semibold text-brand-950">Demo</span>
      <p className="min-w-0 flex-1 truncate">
        {state.error ? (
          <span className="text-red-300">{state.error}</span>
        ) : (
          <>
            <span className="hidden lg:inline">You&apos;re in a shared demo that starts fresh every day. Replies stay inside RelayDesk and never reach anyone.</span>
            <span className="lg:hidden">Shared demo, reset daily</span>
          </>
        )}
      </p>
      <form action={switchAccount} className="hidden shrink-0 sm:block">
        <input type="hidden" name="role" value={other.role} />
        <SwitchButton label={other.label} />
      </form>
      <form action={leaveDemo} className="shrink-0">
        <button type="submit" className={link}>
          <span className="hidden sm:inline">Create your own workspace</span>
          <span className="sm:hidden">Sign up</span>
        </button>
      </form>
    </div>
  )
}

function SwitchButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" disabled={pending} className={`${link} inline-flex items-center gap-1.5 font-normal text-white/85`}>
      {pending ? <IconLoader2 className="size-3.5 animate-spin" aria-hidden /> : null}
      {label}
    </button>
  )
}
