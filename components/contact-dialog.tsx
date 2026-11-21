"use client"

import Link from "next/link"
import { startTransition, useActionState, useId, type ReactElement, type ReactNode } from "react"
import { Check, LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { CONTACT_LIMITS, TEAM_SIZES, type ContactField, type ContactState, type ContactTopic } from "@/lib/contact"
import { sendContactRequest } from "@/lib/contact-actions"
import { cn } from "@/lib/utils"

const COPY: Record<ContactTopic, { title: string; description: string; messageLabel: string; placeholder: string }> = {
  sales: {
    title: "Talk to sales",
    description: "Tell us a bit about your team and we'll reply by email.",
    messageLabel: "Anything we should know? (optional)",
    placeholder: "For example: we get about 200 WhatsApp messages a day and want three people answering them.",
  },
  question: {
    title: "Ask us a question",
    description: "Someone on the team reads every message and replies by email.",
    messageLabel: "Your question",
    placeholder: "Can I connect two WhatsApp numbers to the same inbox?",
  },
}

const INITIAL_STATE: ContactState = { status: "idle" }

/**
 * Contact form in a dialog. `trigger` is the element that opens it (rendered without
 * children); `children` becomes the trigger's label.
 */
export function ContactDialog({
  topic = "sales",
  trigger,
  children,
}: {
  topic?: ContactTopic
  trigger: ReactElement
  children: ReactNode
}) {
  return (
    <Dialog>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-5 sm:max-w-lg">
        {/* The popup unmounts when closed, so every visit starts with an empty form. */}
        <ContactForm topic={topic} />
      </DialogContent>
    </Dialog>
  )
}

function ContactForm({ topic }: { topic: ContactTopic }) {
  const [state, formAction, pending] = useActionState(sendContactRequest, INITIAL_STATE)
  const formId = useId()
  const copy = COPY[topic]

  if (state.status === "sent" && state.sentTo) {
    return (
      <>
        <div className="grid justify-items-center gap-3 pt-3 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Check className="size-5" strokeWidth={2.5} />
          </span>
          <DialogTitle className="text-lg font-semibold">
            {state.sentTo.firstName ? `Thanks, ${state.sentTo.firstName}.` : "Thanks."}
          </DialogTitle>
          <DialogDescription className="max-w-sm text-balance">
            Your message is with our team. We&apos;ll reply to{" "}
            <span className="font-medium text-foreground">{state.sentTo.email}</span>.
          </DialogDescription>
        </div>
        <DialogFooter className="-mx-5 -mb-5 p-4">
          <Button variant="outline" render={<Link href="/inbox" />} nativeButton={false}>
            Try the demo inbox
          </Button>
          <DialogClose render={<Button autoFocus />}>Done</DialogClose>
        </DialogFooter>
      </>
    )
  }

  const errors = state.errors ?? {}
  const describedBy = (field: ContactField) => (errors[field] ? `${formId}-${field}-error` : undefined)

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-base font-semibold">{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>

      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          // Dispatching by hand (instead of action={formAction}) stops React from
          // clearing the form, so nothing has to be retyped after a server-side error.
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          startTransition(() => formAction(data))
        }}
      >
        <input type="hidden" name="topic" value={topic} />
        {/* Spam trap: hidden from people and screen readers, irresistible to bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
          <label>
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${formId}-name`} label="Name" error={errors.name}>
            <Input
              id={`${formId}-name`}
              name="name"
              required
              autoComplete="name"
              maxLength={CONTACT_LIMITS.name}
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={describedBy("name")}
              className="h-9"
            />
          </Field>
          <Field id={`${formId}-email`} label="Work email" error={errors.email}>
            <Input
              id={`${formId}-email`}
              name="email"
              type="email"
              required
              autoComplete="email"
              maxLength={CONTACT_LIMITS.email}
              aria-invalid={Boolean(errors.email) || undefined}
              aria-describedby={describedBy("email")}
              className="h-9"
            />
          </Field>
        </div>

        {topic === "sales" && (
          <>
            <Field id={`${formId}-company`} label="Company or shop" error={errors.company}>
              <Input
                id={`${formId}-company`}
                name="company"
                required
                autoComplete="organization"
                maxLength={CONTACT_LIMITS.company}
                aria-invalid={Boolean(errors.company) || undefined}
                aria-describedby={describedBy("company")}
                className="h-9"
              />
            </Field>

            <fieldset className="grid gap-1.5" aria-describedby={describedBy("teamSize")}>
              <legend className="mb-1.5 text-sm font-medium">How many people answer customers?</legend>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {TEAM_SIZES.map((size) => (
                  <label
                    key={size}
                    className={cn(
                      "relative flex h-9 cursor-pointer items-center justify-center rounded-lg border border-input text-sm whitespace-nowrap transition-colors hover:bg-muted",
                      "has-checked:border-foreground has-checked:bg-foreground has-checked:text-background",
                      "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      errors.teamSize && "border-destructive"
                    )}
                  >
                    <input
                      type="radio"
                      name="teamSize"
                      value={size}
                      required
                      className="sr-only"
                    />
                    {size}
                  </label>
                ))}
              </div>
              <FieldError id={describedBy("teamSize")} message={errors.teamSize} />
            </fieldset>
          </>
        )}

        <Field id={`${formId}-message`} label={copy.messageLabel} error={errors.message}>
          <Textarea
            id={`${formId}-message`}
            name="message"
            rows={3}
            required={topic === "question"}
            maxLength={CONTACT_LIMITS.message}
            placeholder={copy.placeholder}
            aria-invalid={Boolean(errors.message) || undefined}
            aria-describedby={describedBy("message")}
            className="min-h-20"
          />
        </Field>

        {state.formError && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {state.formError}
          </p>
        )}
      </form>

      <DialogFooter className="-mx-5 -mb-5 p-4">
        <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" form={formId} disabled={pending} className="min-w-32">
          {pending ? (
            <>
              <LoaderCircle className="animate-spin" />
              Sending…
            </>
          ) : (
            "Send message"
          )}
        </Button>
      </DialogFooter>
    </>
  )
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      <FieldError id={error ? `${id}-error` : undefined} message={error} />
    </div>
  )
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-[13px] text-destructive">
      {message}
    </p>
  )
}
