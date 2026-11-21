"use client"

import Link from "next/link"

import { signIn, signUp, requestReset, resetPassword, acceptInvite } from "@/app/(auth)/actions"
import { Field, FormError, FormNotice, SubmitButton, useAuthForm } from "@/components/auth/auth-form"

export function SignInForm({ next, notice }: { next?: string; notice?: string }) {
  const { state, pending, onSubmit } = useAuthForm(signIn)
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormNotice message={notice} />
      <FormError message={state.error} />
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Email" name="email" type="email" autoComplete="email" required autoFocus error={state.fields?.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={state.fields?.password}
        action={
          <Link href="/forgot-password" className="text-[13px] font-medium text-gray-600 hover:text-gray-900 hover:underline dark:text-gray-400 dark:hover:text-white">
            Forgot password?
          </Link>
        }
      />
      <SubmitButton pending={pending}>Sign in</SubmitButton>
    </form>
  )
}

export function SignUpForm() {
  const { state, pending, onSubmit } = useAuthForm(signUp)
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <Field label="Your name" name="name" autoComplete="name" required autoFocus error={state.fields?.name} />
      <Field label="Work email" name="email" type="email" autoComplete="email" required error={state.fields?.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={state.fields?.password}
      />
      <Field
        label="Company or team name"
        name="workspaceName"
        autoComplete="organization"
        required
        hint="This becomes your workspace. You can rename it later."
        error={state.fields?.workspaceName}
      />
      <SubmitButton pending={pending}>Create workspace</SubmitButton>
    </form>
  )
}

export function ForgotPasswordForm() {
  const { state, pending, onSubmit } = useAuthForm(requestReset)
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <FormNotice message={state.notice} />
      <Field label="Email" name="email" type="email" autoComplete="email" required autoFocus error={state.fields?.email} />
      <SubmitButton pending={pending}>Send reset link</SubmitButton>
    </form>
  )
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { state, pending, onSubmit } = useAuthForm(resetPassword)
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        autoFocus
        hint="At least 8 characters."
        error={state.fields?.password}
      />
      <Field label="Repeat it" name="confirm" type="password" autoComplete="new-password" required error={state.fields?.confirm} />
      <SubmitButton pending={pending}>Save password and sign in</SubmitButton>
    </form>
  )
}

export function AcceptInviteForm({
  token,
  email,
  mode,
}: {
  token: string
  email: string
  /** "signed-in": just confirm; "existing": confirm with password; "new": create an account. */
  mode: "signed-in" | "existing" | "new"
}) {
  const { state, pending, onSubmit } = useAuthForm(acceptInvite)
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormError message={state.error} />
      <input type="hidden" name="token" value={token} />
      <Field label="Email" name="email" type="email" value={email} readOnly disabled />
      {mode === "new" && (
        <Field label="Your name" name="name" autoComplete="name" required autoFocus error={state.fields?.name} />
      )}
      {mode !== "signed-in" && (
        <Field
          label={mode === "new" ? "Choose a password" : "Your password"}
          name="password"
          type="password"
          autoComplete={mode === "new" ? "new-password" : "current-password"}
          required
          autoFocus={mode === "existing"}
          hint={mode === "new" ? "At least 8 characters." : undefined}
          error={state.fields?.password}
        />
      )}
      <SubmitButton pending={pending}>{mode === "new" ? "Create account and join" : "Join workspace"}</SubmitButton>
    </form>
  )
}
