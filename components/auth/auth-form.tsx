"use client"

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react"
import { LoaderCircle } from "lucide-react"

import type { AuthFormState } from "@/app/(auth)/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type Action = (state: AuthFormState, formData: FormData) => Promise<AuthFormState>

/**
 * Runs a Server Action from a form without React's automatic form reset, so people
 * don't have to retype everything after a validation error.
 */
export function useAuthForm(action: Action) {
  const [state, formAction, pending] = useActionState(action, {})
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    startTransition(() => formAction(data))
  }
  return { state, pending, onSubmit }
}

export function AuthHeading({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-gray-950 dark:text-white">{title}</h1>
      {description && <p className="mt-2 text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">{description}</p>}
    </div>
  )
}

export function Field({
  label,
  name,
  error,
  hint,
  action,
  className,
  ...input
}: React.ComponentProps<typeof Input> & { label: string; name: string; error?: string; hint?: string; action?: ReactNode }) {
  const id = `field-${name}`
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-gray-900 dark:text-gray-100">
          {label}
        </label>
        {action}
      </div>
      <Input
        id={id}
        name={name}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="h-10 bg-white text-[15px] dark:bg-white/5"
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-gray-500 dark:text-gray-400">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {message}
    </p>
  )
}

export function FormNotice({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
      {message}
    </p>
  )
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-10 w-full rounded-lg bg-[#f2a428] text-[15px] font-semibold text-[#1a1202] hover:bg-[#f4b347] disabled:opacity-70"
    >
      {pending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  )
}
