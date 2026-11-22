"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { IconArrowLeft, IconExternalLink } from "@tabler/icons-react"

import type { Channel } from "@/lib/shared/types"
import { api } from "@/lib/client/api"
import { useDesk } from "@/lib/client/desk-data"
import { CHANNEL_NAMES } from "@/lib/client/format"
import { AgentAvatar, ChannelIcon } from "@/components/desk/parts"
import { ChannelFields, channelDefaults, type ChannelFormValue } from "@/components/desk/settings/channel-fields"
import { ConfirmButton, CopyField, DemoNote, Field, inputClass, SaveButton, SettingsCard, Toggle, useAction } from "@/components/desk/settings/ui"
import { cn } from "@/lib/utils"

const CHANNEL_INTROS: Record<Channel, string> = {
  widget: "A chat button on your website. Visitors write in; you answer live, and they can leave their email.",
  email: "Your support address, like support@yourcompany.com. Emails become conversations and replies thread properly.",
  whatsapp: "Your WhatsApp Business number, through Meta's Cloud API. Customers message you on WhatsApp as usual.",
  messenger: "Messages to your Facebook Page.",
  instagram: "Direct messages to your Instagram professional account.",
}

export interface InboxListItem {
  id: string
  name: string
  channel: Channel
  enabled: boolean
  memberCount: number
  openCount: number
  lastError: string | null
  detail: string
}

export function InboxList({ inboxes }: { inboxes: InboxListItem[] }) {
  return (
    <SettingsCard
      title="Inboxes"
      description="Each inbox is one place customers reach you. Conversations from all of them land in the same inbox for your team."
      actions={
        <Link href="/settings/inboxes/new" className="inline-flex h-9 items-center rounded-[10px] bg-brand-400 px-3.5 text-[13px] font-semibold text-brand-950 hover:bg-brand-300">
          Add an inbox
        </Link>
      }
      bodyClassName="p-0"
    >
      <ul className="divide-y divide-desk-line">
        {inboxes.map((inbox) => (
          <li key={inbox.id}>
            <Link href={`/settings/inboxes/${inbox.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-desk-subtle/60">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-desk-subtle">
                <ChannelIcon channel={inbox.channel} colored className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-[14.5px] font-semibold text-desk-ink">{inbox.name}</span>
                  {!inbox.enabled ? <span className="rounded-full bg-desk-subtle px-2 py-0.5 text-[11px] font-medium text-desk-ink-3">Off</span> : null}
                  {inbox.lastError ? <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 dark:bg-red-400/10 dark:text-red-300">Needs attention</span> : null}
                </span>
                <span className="block truncate text-[12.5px] text-desk-ink-3">
                  {CHANNEL_NAMES[inbox.channel]}
                  {inbox.detail ? ` · ${inbox.detail}` : ""} · {inbox.memberCount} {inbox.memberCount === 1 ? "person" : "people"}
                </span>
              </span>
              <span className="shrink-0 text-right text-[12.5px] text-desk-ink-3">
                <span className="block text-[14px] font-semibold text-desk-ink tabular-nums">{inbox.openCount}</span>
                open
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SettingsCard>
  )
}

export function NewInbox() {
  const router = useRouter()
  const [channel, setChannel] = useState<Channel | null>(null)
  const [name, setName] = useState("")
  const [form, setForm] = useState<ChannelFormValue>({})
  const { run, pending, fields } = useAction()
  const demo = useDesk().workspace.demo

  if (!channel) {
    return (
      <SettingsCard title="Add an inbox" description="Pick where customers will reach you.">
        {demo ? (
          <DemoNote className="mb-4">
            The demo can add website chat inboxes. Connecting email, WhatsApp, Messenger or Instagram needs real accounts, so create your own workspace for those.
          </DemoNote>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {(["widget", "email", "whatsapp", "messenger", "instagram"] as Channel[]).map((option) => (
            <button
              key={option}
              type="button"
              disabled={demo && option !== "widget"}
              onClick={() => {
                setChannel(option)
                setForm(channelDefaults(option))
                setName(option === "widget" ? "Website chat" : option === "email" ? "Support email" : CHANNEL_NAMES[option])
              }}
              className="flex items-start gap-3 rounded-xl border border-desk-line p-4 text-left transition-colors hover:border-brand-400 hover:bg-brand-50/60 disabled:pointer-events-none disabled:opacity-50 dark:hover:bg-brand-400/5"
            >
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-desk-subtle">
                <ChannelIcon channel={option} colored className="size-5" />
              </span>
              <span>
                <span className="block text-[14.5px] font-semibold text-desk-ink">{CHANNEL_NAMES[option]}</span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-desk-ink-3">{CHANNEL_INTROS[option]}</span>
              </span>
            </button>
          ))}
        </div>
      </SettingsCard>
    )
  }

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault()
        const created = await run(() => api.post<{ id: string }>("/api/app/inboxes", { name, channel, form }), { success: "Inbox connected", refresh: false })
        if (created) router.push(`/settings/inboxes/${created.id}?created=1`)
      }}
    >
      <button type="button" onClick={() => setChannel(null)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-desk-ink-2 hover:text-desk-ink">
        <IconArrowLeft className="size-4" /> Choose a different channel
      </button>
      <SetupGuide channel={channel} />
      <SettingsCard title={`Connect ${CHANNEL_NAMES[channel]}`} description={CHANNEL_INTROS[channel]}>
        <div className="space-y-5">
          <Field label="Inbox name" hint="Only your team sees this." error={fields.name}>
            <input className={cn(inputClass, "max-w-md")} value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
          </Field>
          <ChannelFields channel={channel} value={form} onChange={setForm} errors={fields} />
        </div>
      </SettingsCard>
      <div className="flex items-center gap-3">
        <SaveButton pending={pending}>{channel === "widget" ? "Create inbox" : "Check and connect"}</SaveButton>
        {pending && channel !== "widget" ? <span className="text-[13px] text-desk-ink-3">Checking the details with {channel === "email" ? "your mail server" : "Meta"}…</span> : null}
      </div>
    </form>
  )
}

/** The steps to take outside RelayDesk, in order. */
function SetupGuide({ channel, setup }: { channel: Channel; setup?: Record<string, string> }) {
  const steps: Record<Channel, React.ReactNode[]> = {
    widget: [
      "Create the inbox, then copy the one-line code we show you.",
      <>Paste it just before <code className="rounded bg-desk-subtle px-1">&lt;/body&gt;</code> on every page of your site (or in your site builder&apos;s “custom code” setting).</>,
      "Open your site: the chat button appears in the corner. Send a test message and it shows up in your inbox.",
    ],
    email: [
      "Use the address customers already write to. You'll need its mail server settings and password.",
      "For Gmail or Google Workspace: turn on 2-step verification, then create an app password and use it here (smtp.gmail.com, port 465 with SSL; imap.gmail.com, port 993).",
      "For Microsoft 365: Microsoft no longer accepts passwords over IMAP, so turn IMAP off and use forwarding. Sending works at smtp.office365.com, port 587, if your admin allows authenticated SMTP for the mailbox. Personal Outlook.com accounts can't sign in with a password.",
      "We sign in to check the details before saving. New mail is fetched about every minute; earlier mail isn't imported.",
      "Prefer forwarding? Turn off IMAP and point an inbound-mail service (like Postmark, Mailgun or Cloudflare Email Routing) at the address we show after saving.",
    ],
    whatsapp: [
      <>
        In{" "}
        <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
          Meta for Developers
        </a>
        , create a Business app and add the WhatsApp product. Add and verify your business phone number.
      </>,
      "From WhatsApp → API setup, copy the phone number ID and the WhatsApp Business Account ID.",
      "In Business settings → System users, create a system user, give it the app and your WhatsApp account, and generate a token that never expires with whatsapp_business_messaging and whatsapp_business_management.",
      "From App settings → Basic, copy the app secret.",
      "After you connect here, paste our webhook URL and verify token in WhatsApp → Configuration → Webhook, and subscribe to the “messages” field.",
    ],
    messenger: [
      <>
        In{" "}
        <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
          Meta for Developers
        </a>
        , create a Business app and add the Messenger product.
      </>,
      "Connect your Facebook Page and generate a Page access token (with pages_messaging and pages_manage_metadata).",
      "From App settings → Basic, copy the app secret.",
      "After you connect here, add our webhook URL and verify token under Messenger → Webhooks, and subscribe the Page to messages, messaging_postbacks, message_deliveries, message_reads and message_echoes.",
      "Before going live with customers outside your team, request Advanced Access for pages_messaging in App Review.",
    ],
    instagram: [
      "Switch the Instagram account to a professional (Business or Creator) account, and allow message access in its privacy settings (Messages → Connected tools).",
      <>
        In{" "}
        <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
          Meta for Developers
        </a>
        , create a Business app, add the Instagram product and choose “API setup with Instagram login”.
      </>,
      "Add the account and generate an access token (instagram_business_basic and instagram_business_manage_messages).",
      "Copy the Instagram app secret from the same page.",
      "After you connect here, paste our webhook URL and verify token in the webhook settings and subscribe to “messages”.",
    ],
  }
  return (
    <SettingsCard title="How to set it up" description={channel === "widget" ? "About two minutes." : "Have these ready before you start."}>
      <ol className="space-y-2.5">
        {steps[channel].map((step, index) => (
          <li key={index} className="flex gap-3 text-[13.5px] leading-relaxed text-desk-ink-2">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[12px] font-semibold text-brand-800 dark:bg-brand-400/15 dark:text-brand-300">
              {index + 1}
            </span>
            <span className="min-w-0 pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {setup?.webhookUrl ? (
        <div className="mt-5 grid gap-4 border-t border-desk-line pt-5">
          <CopyField label="Callback (webhook) URL" value={setup.webhookUrl} />
          <CopyField label="Verify token" value={setup.verifyToken} />
        </div>
      ) : null}
    </SettingsCard>
  )
}

export interface InboxDetailProps {
  inbox: {
    id: string
    name: string
    channel: Channel
    enabled: boolean
    autoAssign: boolean
    teamId: string | null
    config: Record<string, unknown>
    memberIds: string[]
    hasSecrets: Record<string, boolean>
    setup: Record<string, string>
    lastError: string | null
    lastErrorAt: string | null
  }
  agents: { id: string; name: string; avatarUrl: string | null; role: string }[]
  teams: { id: string; name: string }[]
  justCreated: boolean
}

export function InboxDetail({ inbox, agents, teams, justCreated }: InboxDetailProps) {
  const router = useRouter()
  const general = useAction()
  const channelSave = useAction()
  const removal = useAction()
  const demo = useDesk().workspace.demo
  const locked = demo && inbox.channel !== "widget"
  const [values, setValues] = useState({ name: inbox.name, enabled: inbox.enabled, autoAssign: inbox.autoAssign, teamId: inbox.teamId, memberIds: inbox.memberIds })
  const [form, setForm] = useState<ChannelFormValue>(() => ({ ...channelDefaults(inbox.channel), ...inbox.config }))

  return (
    <div className="space-y-5">
      <Link href="/settings/inboxes" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-desk-ink-2 hover:text-desk-ink">
        <IconArrowLeft className="size-4" /> All inboxes
      </Link>

      {inbox.lastError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200">
          <p className="font-semibold">This inbox ran into a problem</p>
          <p className="mt-0.5">{inbox.lastError}</p>
        </div>
      ) : null}

      {inbox.channel === "widget" ? (
        <SettingsCard
          title={justCreated ? "Your chat is ready: add it to your website" : "Add the chat to your website"}
          description="Paste this just before </body> on every page. It loads in the background and doesn't slow your site down."
        >
          <div className="space-y-4">
            <CopyField value={inbox.setup.snippet} multiline />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
              <a href={inbox.setup.chatLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                Open the chat as a customer would <IconExternalLink className="size-3.5" />
              </a>
              <span className="text-desk-ink-3">You can also share that link anywhere: in emails, your bio, or a QR code.</span>
            </div>
            <p className="text-[13px] text-desk-ink-3">
              Step-by-step guides for WordPress, Shopify, Webflow, Wix, Squarespace, Google Tag Manager and Next.js are in the{" "}
              <a href="/docs/chat/install" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                install guide
              </a>
              .
            </p>
            <details className="text-[13px] text-desk-ink-2">
              <summary className="cursor-pointer font-medium text-desk-ink">Developers: control the chat from your own code</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-desk-subtle p-3 font-mono text-[12px] leading-relaxed">{`// Fill in the visitor's details (for signed-in customers, see Identity verification below)
RelayDesk.identify({ name: "Wanjiru Kamau", email: "wanjiru@example.com" })

// When they sign out, forget them; boot() shows the chat again for the next person
RelayDesk.shutdown()
RelayDesk.boot()

// Open or close it from your own button
RelayDesk.open()
RelayDesk.close()

// React to unread messages
RelayDesk.on("unread", (count) => console.log(count))

// Hide the default button: set this before the script tag
window.RelayDeskSettings = { hideLauncher: true }`}</pre>
              <a href="/docs/chat/javascript-api" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                JavaScript API reference <IconExternalLink className="size-3.5" />
              </a>
            </details>
          </div>
        </SettingsCard>
      ) : null}
      {inbox.channel === "widget" ? <IdentityVerificationCard inbox={inbox} /> : inbox.channel === "email" ? (
        <SettingsCard title="Receiving email" description={inbox.config.imap && (inbox.config.imap as { enabled?: boolean }).enabled ? "New mail is fetched over IMAP about once a minute." : "Forward incoming mail to this address with an inbound-mail service."}>
          <CopyField label="Inbound webhook (raw MIME or Postmark JSON)" value={inbox.setup.inboundWebhook} />
          <p className="mt-2 text-[12.5px] text-desk-ink-3">Keep this URL private: anyone with it can add email to this inbox.</p>
        </SettingsCard>
      ) : (
        <SetupGuide channel={inbox.channel} setup={inbox.setup} />
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          void general.run(() => api.patch(`/api/app/inboxes/${inbox.id}`, values), { success: "Inbox saved" })
        }}
      >
        <SettingsCard title="Inbox settings">
          <div className="space-y-5">
            <Field label="Name" error={general.fields.name}>
              <input className={cn(inputClass, "max-w-md")} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} required maxLength={80} />
            </Field>
            <Toggle checked={values.enabled} onChange={(enabled) => setValues({ ...values, enabled })} label="Inbox is on" hint="While it's off, new messages to this inbox are ignored and not saved, and the website chat is hidden. Nothing already here is deleted." />
            <Toggle
              checked={values.autoAssign}
              onChange={(autoAssign) => setValues({ ...values, autoAssign })}
              label="Assign new conversations automatically"
              hint="Round-robin between the people below who are online. Needs auto-assignment on in General settings too."
            />
            {teams.length ? (
              <Field label="Route to team" optional hint="New conversations here get this team, and are assigned within it.">
                <select className={cn(inputClass, "max-w-md")} value={values.teamId ?? ""} onChange={(event) => setValues({ ...values, teamId: event.target.value || null })}>
                  <option value="">No team</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium text-desk-ink">Who works in this inbox</legend>
              <p className="mb-3 text-[12px] text-desk-ink-3">Agents only see conversations from inboxes they&apos;re in. Admins see everything.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {agents.map((agent) => (
                  <label key={agent.id} className="flex items-center gap-3 rounded-lg border border-desk-line px-3 py-2">
                    <input
                      type="checkbox"
                      checked={values.memberIds.includes(agent.id)}
                      onChange={(event) =>
                        setValues({ ...values, memberIds: event.target.checked ? [...values.memberIds, agent.id] : values.memberIds.filter((id) => id !== agent.id) })
                      }
                      className="size-4 accent-[#f2a428]"
                    />
                    <AgentAvatar agent={agent} size={26} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-desk-ink">{agent.name}</span>
                    {agent.role === "admin" ? <span className="text-[11px] text-desk-ink-3">Admin</span> : null}
                  </label>
                ))}
              </div>
            </fieldset>
            <SaveButton pending={general.pending} />
          </div>
        </SettingsCard>
      </form>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          void channelSave.run(() => api.patch(`/api/app/inboxes/${inbox.id}`, { form }), { success: inbox.channel === "widget" ? "Chat appearance saved" : "Connection checked and saved" })
        }}
      >
        <SettingsCard title={inbox.channel === "widget" ? "Appearance and behaviour" : "Connection"} description={inbox.channel === "widget" ? "Changes show on your website within a minute." : "We check the details with the provider when you save."}>
          <div className="space-y-5">
            {locked ? <DemoNote>This demo inbox isn&apos;t connected to a real account, so its connection details can&apos;t be changed.</DemoNote> : null}
            <ChannelFields channel={inbox.channel} value={form} onChange={setForm} errors={channelSave.fields} hasSecrets={inbox.hasSecrets} />
            <SaveButton pending={channelSave.pending} disabled={locked} />
          </div>
        </SettingsCard>
      </form>

      {demo ? null : (
        <SettingsCard title="Delete this inbox" description="Removes the inbox and every conversation in it. This can't be undone.">
          <ConfirmButton
            variant="button"
            label="Delete inbox"
            title={`Delete ${inbox.name}?`}
            description="All of its conversations and messages are deleted too. Customers' profiles stay."
            onConfirm={async () => {
              const done = await removal.run(() => api.delete(`/api/app/inboxes/${inbox.id}`), { success: "Inbox deleted", refresh: false })
              if (done) router.push("/settings/inboxes")
            }}
          />
        </SettingsCard>
      )}
    </div>
  )
}

const SIGNING_EXAMPLES: Array<{ label: string; code: string }> = [
  {
    label: "Node.js",
    code: `import crypto from "node:crypto"

const hash = crypto.createHmac("sha256", process.env.RELAYDESK_IDENTITY_KEY).update(String(user.id)).digest("hex")`,
  },
  { label: "PHP", code: `$hash = hash_hmac("sha256", (string) $user->id, getenv("RELAYDESK_IDENTITY_KEY"));` },
  {
    label: "Python",
    code: `import hashlib, hmac, os

hash = hmac.new(os.environ["RELAYDESK_IDENTITY_KEY"].encode(), str(user.id).encode(), hashlib.sha256).hexdigest()`,
  },
  { label: "Ruby", code: `hash = OpenSSL::HMAC.hexdigest("SHA256", ENV["RELAYDESK_IDENTITY_KEY"], user.id.to_s)` },
]

/** Lets the website vouch for signed-in customers with an HMAC of their id, made on its server. */
function IdentityVerificationCard({ inbox }: { inbox: InboxDetailProps["inbox"] }) {
  const action = useAction()
  const [example, setExample] = useState(SIGNING_EXAMPLES[0].label)
  const identity = { enabled: false, required: false, ...(inbox.config.identity as { enabled?: boolean; required?: boolean } | undefined) }
  const key = inbox.setup.identityKey
  const save = (patch: { enabled?: boolean; required?: boolean; regenerateKey?: boolean }, success: string) =>
    action.run(() => api.patch(`/api/app/inboxes/${inbox.id}/identity`, patch), { success })

  return (
    <SettingsCard
      title="Identity verification"
      description="Let your website vouch for customers who are signed in. Their chats follow them between devices, they're matched to the customer with the same ID here, and your team sees they're verified."
    >
      <div className="space-y-5">
        <Toggle
          checked={identity.enabled}
          disabled={action.pending}
          onChange={(enabled) => void save({ enabled }, enabled ? "Identity verification is on" : "Identity verification is off")}
          label="Verify signed-in visitors"
          hint="Your server signs each signed-in user's ID with the key below; the chat checks the signature."
        />
        {identity.enabled && key ? (
          <>
            <div>
              <CopyField label="Identity key" value={key} />
              <p className="mt-1.5 text-[12px] text-desk-ink-3">Keep it on your server, like a password. Never put it in your web pages or app.</p>
            </div>
            <div className="space-y-2 text-[13px] text-desk-ink-2">
              <p className="font-medium text-desk-ink">1. On your server, sign the user&apos;s ID</p>
              <div role="tablist" aria-label="Language" className="flex flex-wrap gap-1">
                {SIGNING_EXAMPLES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="tab"
                    aria-selected={example === item.label}
                    onClick={() => setExample(item.label)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-[12px] font-medium",
                      example === item.label ? "bg-desk-ink text-desk-surface" : "text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <pre className="overflow-x-auto rounded-lg bg-desk-subtle p-3 font-mono text-[12px] leading-relaxed">{SIGNING_EXAMPLES.find((item) => item.label === example)?.code}</pre>
              <p className="pt-2 font-medium text-desk-ink">2. On the page, before the chat script, say who&apos;s signed in</p>
              <pre className="overflow-x-auto rounded-lg bg-desk-subtle p-3 font-mono text-[12px] leading-relaxed">{`<script>
  window.RelayDeskSettings = {
    user: { id: "123", name: "Amina Hassan", email: "amina@example.com", hash: "<the hash from your server>" }
  }
</script>`}</pre>
              <p className="text-[12.5px] text-desk-ink-3">
                In a single-page app, call <code className="font-mono text-[12px]">RelayDesk.identify({"{ id, name, email, hash }"})</code> after sign-in, and{" "}
                <code className="font-mono text-[12px]">RelayDesk.shutdown()</code> when they sign out so the next person starts fresh.{" "}
                <a href="/docs/chat/identity-verification" target="_blank" rel="noopener noreferrer" className="font-medium text-[#1264d6] hover:underline dark:text-blue-400">
                  Full guide
                </a>
              </p>
            </div>
            <Toggle
              checked={identity.required}
              disabled={action.pending}
              onChange={(required) => void save({ required }, required ? "Only signed-in visitors can chat now" : "Guests can chat again")}
              label="Only signed-in visitors can chat"
              hint="Guests still see the chat, but are asked to sign in before they can write."
            />
            <ConfirmButton
              variant="button"
              label="Make a new key"
              title="Make a new identity key?"
              description="Signed-in visitors chat as guests until your website signs with the new key. Their conversations are kept."
              confirmLabel="Make a new key"
              onConfirm={() => save({ regenerateKey: true }, "New identity key made")}
            />
          </>
        ) : null}
      </div>
    </SettingsCard>
  )
}
