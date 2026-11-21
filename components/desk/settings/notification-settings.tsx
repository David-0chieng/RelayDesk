"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import type { BootstrapDTO } from "@/lib/shared/dto"
import type { NotificationPrefs } from "@/lib/shared/types"
import { api, errorMessage } from "@/lib/client/api"
import { keys, useDesk } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"
import { playChime } from "@/components/desk/desk-provider"
import { SettingsCard, Toggle } from "@/components/desk/settings/ui"

export function NotificationSettings() {
  const desk = useDesk()
  const client = useQueryClient()
  const toast = useToast()
  const prefs = desk.me.notificationPrefs
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default")
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPermission("Notification" in window ? Notification.permission : "unsupported"))
    return () => cancelAnimationFrame(frame)
  }, [])

  async function set(patch: Partial<NotificationPrefs>) {
    const before = client.getQueryData<BootstrapDTO>(keys.bootstrap)
    client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) => (old ? { ...old, me: { ...old.me, notificationPrefs: { ...old.me.notificationPrefs, ...patch } } } : old))
    try {
      await api.patch("/api/app/me", { notificationPrefs: patch })
    } catch (error) {
      if (before) client.setQueryData(keys.bootstrap, before)
      toast(errorMessage(error), { tone: "error" })
    }
  }

  return (
    <>
      <SettingsCard title="What to tell you about" description="These show in the bell at the top of the page.">
        <div className="space-y-5">
          <Toggle checked={prefs.assigned} onChange={(value) => set({ assigned: value })} label="A conversation is assigned to me" hint="Including new conversations that auto-assignment gives you." />
          <Toggle checked={prefs.newMessage} onChange={(value) => set({ newMessage: value })} label="A customer replies in my conversations" />
          <Toggle checked={prefs.mention} onChange={(value) => set({ mention: value })} label="Someone @mentions me in a private note" />
          <Toggle checked={prefs.slaBreach} onChange={(value) => set({ slaBreach: value })} label="One of my conversations misses its SLA target" />
        </div>
      </SettingsCard>
      <SettingsCard title="How to tell you" description="Alerts for the things you chose above.">
        <div className="space-y-5">
          <Toggle
            checked={prefs.sound}
            onChange={(value) => {
              void set({ sound: value })
              if (value) playChime()
            }}
            label="Play a sound"
            hint="A soft chime, unless you're already looking at that conversation."
          />
          <Toggle
            checked={prefs.desktop}
            onChange={async (value) => {
              if (value && permission === "default") setPermission(await Notification.requestPermission())
              void set({ desktop: value })
            }}
            disabled={permission === "unsupported" || permission === "denied"}
            label="Desktop alerts"
            hint={
              permission === "denied"
                ? "Your browser is blocking notifications for this site. Allow them in the site settings, then come back."
                : permission === "unsupported"
                  ? "This browser doesn't support desktop notifications."
                  : "Pop-ups when RelayDesk is in a background tab."
            }
          />
          <Toggle
            checked={prefs.email}
            onChange={(value) => set({ email: value })}
            disabled={!desk.systemMail}
            label="Email me too"
            hint={desk.systemMail ? `Sent to ${desk.me.email}.` : "Email alerts need outgoing mail (SMTP_URL) set up on the server."}
          />
        </div>
      </SettingsCard>
    </>
  )
}
