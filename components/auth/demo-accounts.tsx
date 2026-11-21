"use client"

import { useActionState, useEffect, useState } from "react"
import { useFormStatus } from "react-dom"
import { Check, Copy, LoaderCircle } from "lucide-react"

import { signInAsDemo } from "@/app/(auth)/actions"
import { FormError } from "@/components/auth/auth-form"
import { cn } from "@/lib/utils"

export interface DemoAccountCard {
  role: "admin" | "agent"
  name: string
  email: string
}

const AVATAR_TONE: Record<DemoAccountCard["role"], string> = {
  admin: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
  agent: "bg-teal-100 text-teal-900 dark:bg-teal-400/15 dark:text-teal-200",
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

/** The shared demo workspace's accounts, each one click away. */
export function DemoAccounts({ accounts, password, resetHours }: { accounts: DemoAccountCard[]; password: string; resetHours: number }) {
  const [state, formAction, pending] = useActionState(signInAsDemo, {})
  return (
    <section aria-labelledby="demo-accounts-title" className="mt-8">
      <div aria-hidden className="flex items-center gap-3 text-[13px] text-gray-500 dark:text-gray-400">
        <span className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
        or explore the demo
        <span className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
      </div>

      <div className="mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-[0_1px_2px_rgb(16_24_40/0.04)] dark:border-white/10 dark:bg-white/[0.03]">
        <div className="px-4 pt-3.5 pb-3">
          <h2 id="demo-accounts-title" className="text-[14px] font-semibold text-gray-950 dark:text-white">
            Demo accounts
          </h2>
          <p className="mt-1 text-[13px] leading-[1.45] text-gray-600 dark:text-gray-400">
            Mlima Coffee is a sample roaster with conversations, reports and settings to click through. Sign in as the admin to see everything, or as an
            agent to see what your team would.
          </p>
        </div>

        <ul className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
          {accounts.map((account) => (
            <li key={account.role}>
              <form action={formAction} className="flex items-center gap-3 px-4 py-3">
                <input type="hidden" name="role" value={account.role} />
                <span
                  aria-hidden
                  className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", AVATAR_TONE[account.role])}
                >
                  {initials(account.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[14px] font-medium text-gray-950 dark:text-white">
                    <span className="truncate">{account.name}</span>
                    <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-px text-[11px] font-medium text-gray-600 dark:bg-white/10 dark:text-gray-300">
                      {account.role === "admin" ? "Admin" : "Agent"}
                    </span>
                  </p>
                  <p className="truncate text-[12.5px] text-gray-500 dark:text-gray-400">{account.email}</p>
                </div>
                <SignInButton name={account.name} disabled={pending} />
              </form>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/70 px-4 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
          <p className="text-[13px] text-gray-600 dark:text-gray-400">
            Password for both{" "}
            <code className="ml-1 rounded-md bg-white px-1.5 py-0.5 font-mono text-[12.5px] text-gray-900 ring-1 ring-gray-200 dark:bg-white/5 dark:text-gray-100 dark:ring-white/10">
              {password}
            </code>
          </p>
          <CopyButton value={password} />
        </div>
      </div>

      <p className="mt-2.5 text-[12.5px] leading-snug text-gray-500 dark:text-gray-400">
        The demo is shared with other visitors and starts fresh every {resetHours} hours, so please don&apos;t enter anything private.
      </p>
      {state.error && (
        <div className="mt-3">
          <FormError message={state.error} />
        </div>
      )}
    </section>
  )
}

function SignInButton({ name, disabled }: { name: string; disabled: boolean }) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={disabled}
      aria-label={`Sign in as ${name}`}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 text-[13px] font-medium text-gray-900 shadow-xs transition-colors outline-none hover:bg-gray-50 focus-visible:ring-3 focus-visible:ring-amber-400/50 disabled:cursor-default disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
    >
      {pending && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
      {pending ? "Opening…" : "Sign in"}
    </button>
  )
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true), () => {})}
      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-gray-600 transition-colors outline-none hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-3 focus-visible:ring-amber-400/50 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
    >
      {copied ? <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  )
}
