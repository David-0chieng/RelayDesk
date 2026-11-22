"use client"

import { useState } from "react"

import type { Channel } from "@/lib/shared/types"
import { Field, inputClass, textareaClass, Toggle } from "@/components/desk/settings/ui"
import { cn } from "@/lib/utils"

export type ChannelFormValue = Record<string, unknown>

const get = (value: ChannelFormValue, path: string) =>
  path.split(".").reduce<unknown>((current, key) => (current && typeof current === "object" ? (current as Record<string, unknown>)[key] : undefined), value)

function set(value: ChannelFormValue, path: string, next: unknown): ChannelFormValue {
  const [head, ...rest] = path.split(".")
  if (!rest.length) return { ...value, [head]: next }
  return { ...value, [head]: set((value[head] as ChannelFormValue) ?? {}, rest.join("."), next) }
}

/** Starting values for a new inbox of each kind. */
export function channelDefaults(channel: Channel): ChannelFormValue {
  switch (channel) {
    case "widget":
      return {
        color: "#f2a428",
        title: "Hi there 👋",
        subtitle: "We usually reply in a few minutes.",
        welcome: "Ask us anything, we're happy to help.",
        replyTime: "minutes",
        position: "right",
        preChat: { enabled: true, requireEmail: true, message: "Tell us who you are so we can follow up if you leave." },
        allowedOrigins: [],
      }
    case "email":
      return {
        emailAddress: "",
        displayName: "",
        smtp: { host: "", port: 587, secure: false, user: "" },
        imap: { enabled: true, host: "", port: 993, secure: true, user: "", mailbox: "INBOX" },
        signature: "",
      }
    case "messenger":
    case "instagram":
      return { humanAgentTag: false }
    default:
      return {}
  }
}

/** Fields for one channel's connection settings. Secrets are never shown; blank means "keep". */
export function ChannelFields({
  channel,
  value,
  onChange,
  errors,
  hasSecrets = {},
}: {
  channel: Channel
  value: ChannelFormValue
  onChange: (value: ChannelFormValue) => void
  errors: Record<string, string>
  hasSecrets?: Record<string, boolean>
}) {
  const text = (path: string) => (get(value, path) as string | undefined) ?? ""
  const update = (path: string, next: unknown) => onChange(set(value, path, next))
  const secretHint = (key: string, hint: string) => (hasSecrets[key] ? "Saved. Leave empty to keep the current one." : hint)

  if (channel === "widget") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Colour" hint="Used for the launcher, header and the visitor's messages.">
          <span className="flex gap-2">
            <input type="color" value={text("color") || "#f2a428"} onChange={(event) => update("color", event.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-desk-line bg-desk-surface p-1" />
            <input className={inputClass} value={text("color")} onChange={(event) => update("color", event.target.value)} maxLength={7} aria-invalid={Boolean(errors.color)} />
          </span>
        </Field>
        <Field label="Position">
          <select className={inputClass} value={text("position") || "right"} onChange={(event) => update("position", event.target.value)}>
            <option value="right">Bottom right</option>
            <option value="left">Bottom left</option>
          </select>
        </Field>
        <Field label="Heading">
          <input className={inputClass} value={text("title")} onChange={(event) => update("title", event.target.value)} maxLength={60} />
        </Field>
        <Field label="Tagline">
          <input className={inputClass} value={text("subtitle")} onChange={(event) => update("subtitle", event.target.value)} maxLength={120} />
        </Field>
        <Field label="Welcome message" className="sm:col-span-2" hint="The first message visitors see.">
          <textarea className={textareaClass} rows={2} value={text("welcome")} onChange={(event) => update("welcome", event.target.value)} maxLength={500} />
        </Field>
        <Field label="Usual reply time" hint="Shown under the heading.">
          <select className={inputClass} value={text("replyTime") || "minutes"} onChange={(event) => update("replyTime", event.target.value)}>
            <option value="minutes">In a few minutes</option>
            <option value="hour">Within an hour</option>
            <option value="day">Within a day</option>
          </select>
        </Field>
        <div className="space-y-3 sm:col-span-2">
          <Toggle
            checked={Boolean(get(value, "preChat.enabled"))}
            onChange={(checked) => update("preChat.enabled", checked)}
            label="Ask for name and email before the first message"
            hint="So you can follow up by email if the visitor leaves."
          />
          {get(value, "preChat.enabled") ? (
            <div className="grid gap-3 border-l-2 border-desk-line pl-4">
              <Toggle checked={Boolean(get(value, "preChat.requireEmail"))} onChange={(checked) => update("preChat.requireEmail", checked)} label="Email is required" />
              <Field label="Form message">
                <input className={inputClass} value={text("preChat.message")} onChange={(event) => update("preChat.message", event.target.value)} maxLength={200} />
              </Field>
            </div>
          ) : null}
        </div>
        <Field
          label="Allowed websites"
          optional
          className="sm:col-span-2"
          hint="One per line, like https://shop.example.com or *.example.com. Leave empty to allow any site."
        >
          <textarea
            className={cn(textareaClass, "font-mono text-[13px]")}
            rows={3}
            value={((get(value, "allowedOrigins") as string[] | undefined) ?? []).join("\n")}
            onChange={(event) => update("allowedOrigins", event.target.value.split("\n").map((line) => line.trim()).filter(Boolean))}
            placeholder="https://www.example.com"
          />
        </Field>
      </div>
    )
  }

  if (channel === "email") {
    const imapOn = Boolean(get(value, "imap.enabled"))
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Support email address" error={errors.emailAddress} hint="Customers write to this address and see it on your replies.">
            <input className={inputClass} type="email" value={text("emailAddress")} onChange={(event) => update("emailAddress", event.target.value)} placeholder="support@yourcompany.com" required />
          </Field>
          <Field label="Sender name" optional hint="The name on your replies. Defaults to the inbox name.">
            <input className={inputClass} value={text("displayName")} onChange={(event) => update("displayName", event.target.value)} placeholder="Kilele Support" maxLength={80} />
          </Field>
        </div>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[14px] font-semibold text-desk-ink">Sending (SMTP)</legend>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px_minmax(0,1fr)]">
            <Field label="Server" error={errors["smtp.host"]}>
              <input className={inputClass} value={text("smtp.host")} onChange={(event) => update("smtp.host", event.target.value)} placeholder="smtp.gmail.com" />
            </Field>
            <Field label="Port">
              <input className={inputClass} type="number" value={String(get(value, "smtp.port") ?? 587)} onChange={(event) => update("smtp.port", Number(event.target.value))} />
            </Field>
            <Field label="Username" optional hint="Usually the email address.">
              <input className={inputClass} value={text("smtp.user")} onChange={(event) => update("smtp.user", event.target.value)} autoComplete="off" />
            </Field>
            <Field label="Password" error={errors.smtpPassword} hint={secretHint("smtpPassword", "For Gmail, use an app password, not your Google password.")} className="sm:col-span-2">
              <input className={inputClass} type="password" value={text("smtpPassword")} onChange={(event) => update("smtpPassword", event.target.value)} autoComplete="new-password" />
            </Field>
            <div className="flex items-end pb-2.5">
              <label className="flex items-center gap-2 text-[13px] text-desk-ink-2">
                <input type="checkbox" checked={Boolean(get(value, "smtp.secure"))} onChange={(event) => update("smtp.secure", event.target.checked)} className="size-4 accent-[#f2a428]" />
                SSL from the start (port 465)
              </label>
            </div>
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[14px] font-semibold text-desk-ink">Receiving</legend>
          <Toggle
            checked={imapOn}
            onChange={(checked) => update("imap.enabled", checked)}
            label="Fetch new mail over IMAP"
            hint="Checked about once a minute. Or turn this off and forward mail to the inbound address shown after you save."
          />
          {imapOn ? (
            <div className="grid gap-4 border-l-2 border-desk-line pl-4 sm:grid-cols-[minmax(0,1fr)_110px_minmax(0,1fr)]">
              <Field label="Server" error={errors["imap.host"]}>
                <input className={inputClass} value={text("imap.host")} onChange={(event) => update("imap.host", event.target.value)} placeholder="imap.gmail.com" />
              </Field>
              <Field label="Port">
                <input className={inputClass} type="number" value={String(get(value, "imap.port") ?? 993)} onChange={(event) => update("imap.port", Number(event.target.value))} />
              </Field>
              <Field label="Folder">
                <input className={inputClass} value={text("imap.mailbox") || "INBOX"} onChange={(event) => update("imap.mailbox", event.target.value)} />
              </Field>
              <Field label="Username" optional hint="Leave empty to use the SMTP username.">
                <input className={inputClass} value={text("imap.user")} onChange={(event) => update("imap.user", event.target.value)} autoComplete="off" />
              </Field>
              <Field label="Password" optional hint={secretHint("imapPassword", "Leave empty to use the SMTP password.")} className="sm:col-span-2">
                <input className={inputClass} type="password" value={text("imapPassword")} onChange={(event) => update("imapPassword", event.target.value)} autoComplete="new-password" />
              </Field>
            </div>
          ) : null}
        </fieldset>
        <Field label="Signature" optional hint="Added below every reply.">
          <textarea className={textareaClass} rows={3} value={text("signature")} onChange={(event) => update("signature", event.target.value)} maxLength={2000} placeholder={"Kilele Outdoors Support\nkilele.example"} />
        </Field>
      </div>
    )
  }

  const appSecret = (
    <Field
      label="App secret"
      error={errors.appSecret}
      hint={secretHint(
        "appSecret",
        channel === "instagram"
          ? "The Instagram app secret, from API setup with Instagram login (not the one under App settings → Basic). Used to check webhooks really come from Meta."
          : "Meta app dashboard → App settings → Basic. Used to check webhooks really come from Meta."
      )}
    >
      <input className={inputClass} type="password" value={text("appSecret")} onChange={(event) => update("appSecret", event.target.value)} autoComplete="new-password" />
    </Field>
  )

  if (channel === "whatsapp") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone number ID" error={errors.phoneNumberId} hint="WhatsApp → API setup, under the number.">
          <input className={inputClass} value={text("phoneNumberId")} onChange={(event) => update("phoneNumberId", event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="WhatsApp Business Account ID" error={errors.wabaId} hint="Shown next to the phone number ID.">
          <input className={inputClass} value={text("wabaId")} onChange={(event) => update("wabaId", event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Permanent access token" error={errors.accessToken} hint={secretHint("accessToken", "A system user token with whatsapp_business_messaging and whatsapp_business_management.")}>
          <input className={inputClass} type="password" value={text("accessToken")} onChange={(event) => update("accessToken", event.target.value)} autoComplete="new-password" />
        </Field>
        {appSecret}
      </div>
    )
  }

  const humanAgent = (
    <div className="sm:col-span-2">
      <Toggle
        checked={Boolean(get(value, "humanAgentTag"))}
        onChange={(checked) => update("humanAgentTag", checked)}
        label="Reply for up to 7 days (human agent tag)"
        hint="Meta normally allows replies for 24 hours after the customer's last message. Only turn this on if your app has the Human Agent permission approved."
      />
    </div>
  )

  if (channel === "messenger") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Facebook Page ID" error={errors.pageId} hint="Page → About → Page transparency, or the Page's settings.">
          <input className={inputClass} value={text("pageId")} onChange={(event) => update("pageId", event.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Page access token" error={errors.pageAccessToken} hint={secretHint("pageAccessToken", "A long-lived token with pages_messaging and pages_manage_metadata.")}>
          <input className={inputClass} type="password" value={text("pageAccessToken")} onChange={(event) => update("pageAccessToken", event.target.value)} autoComplete="new-password" />
        </Field>
        {appSecret}
        {humanAgent}
      </div>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Instagram access token" error={errors.accessToken} hint={secretHint("accessToken", "From Instagram → API setup with Instagram login, for your professional account.")}>
        <input className={inputClass} type="password" value={text("accessToken")} onChange={(event) => update("accessToken", event.target.value)} autoComplete="new-password" />
      </Field>
      {appSecret}
      {humanAgent}
    </div>
  )
}

export function useChannelForm(channel: Channel, initial?: ChannelFormValue) {
  return useState<ChannelFormValue>(() => initial ?? channelDefaults(channel))
}
