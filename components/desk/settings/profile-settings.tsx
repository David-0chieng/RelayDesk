"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { IconLoader2 } from "@tabler/icons-react"

import type { AttachmentDTO, BootstrapDTO } from "@/lib/shared/dto"
import { api, errorMessage } from "@/lib/client/api"
import { keys, useDesk } from "@/lib/client/desk-data"
import { useToast } from "@/lib/client/toast"
import { AgentAvatar } from "@/components/desk/parts"
import { DemoNote, Field, inputClass, SaveButton, SettingsCard, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"

export function ProfileSettings() {
  const desk = useDesk()
  const client = useQueryClient()
  const toast = useToast()
  const me = desk.me
  const demo = desk.workspace.demo
  const [values, setValues] = useState({ name: me.name, jobTitle: me.jobTitle, phone: me.phone })
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const save = useAction()
  const password = useAction()
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" })

  const applyMe = (patch: Partial<BootstrapDTO["me"]>) =>
    client.setQueryData<BootstrapDTO>(keys.bootstrap, (old) => (old ? { ...old, me: { ...old.me, ...patch } } : old))

  async function uploadAvatar(file: File) {
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.type)) {
      toast("Choose a PNG, JPG, GIF or WebP image.", { tone: "error" })
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.set("file", file)
      form.set("kind", "avatar")
      const uploaded = await api.post<AttachmentDTO>("/api/app/files", form)
      const updated = await api.patch<BootstrapDTO["me"]>("/api/app/me", { avatarFileId: uploaded.id })
      applyMe(updated)
      toast("Photo updated")
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <SettingsCard title="Profile" description="This is how teammates and customers see you in conversations.">
        {demo ? <DemoNote className="mb-5">This is a shared demo account, so its name, photo and password stay as they are.</DemoNote> : null}
        <div className="flex flex-wrap items-center gap-4">
          <AgentAvatar agent={me} size={72} className="text-[26px]" />
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void uploadAvatar(file)
              event.target.value = ""
            }}
          />
          <Button type="button" variant="outline" className="h-10 rounded-[10px]" disabled={uploading || demo} onClick={() => fileRef.current?.click()}>
            {uploading ? <IconLoader2 className="size-4 animate-spin" /> : null}
            {me.avatarUrl ? "Change photo" : "Upload a photo"}
          </Button>
          {me.avatarUrl && !demo ? (
            <button
              type="button"
              className="text-[13.5px] font-medium text-desk-ink-2 hover:text-desk-ink"
              onClick={async () => {
                try {
                  applyMe(await api.patch<BootstrapDTO["me"]>("/api/app/me", { avatarFileId: null }))
                } catch (error) {
                  toast(errorMessage(error), { tone: "error" })
                }
              }}
            >
              Remove
            </button>
          ) : null}
        </div>
        <form
          className="mt-6 grid gap-4 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault()
            const updated = await save.run(() => api.patch<BootstrapDTO["me"]>("/api/app/me", values), { success: "Profile saved", refresh: false })
            if (updated) applyMe(updated)
          }}
        >
          <Field label="Full name" error={save.fields.name}>
            <input className={inputClass} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} required maxLength={80} autoComplete="name" disabled={demo} />
          </Field>
          <Field label="Job title" optional>
            <input className={inputClass} value={values.jobTitle} onChange={(event) => setValues({ ...values, jobTitle: event.target.value })} maxLength={80} placeholder="Support lead" disabled={demo} />
          </Field>
          <Field label="Email" hint="You sign in with this address.">
            <input className={inputClass} value={me.email} disabled readOnly />
          </Field>
          <Field label="Phone" optional>
            <input className={inputClass} value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} maxLength={30} placeholder="+254 7XX XXX XXX" autoComplete="tel" disabled={demo} />
          </Field>
          <div className="sm:col-span-2">
            <SaveButton pending={save.pending} disabled={demo || (values.name === me.name && values.jobTitle === me.jobTitle && values.phone === me.phone)} />
          </div>
        </form>
      </SettingsCard>

      <SettingsCard title="Password" description="Use at least 8 characters. Changing it keeps you signed in here.">
        {demo ? <DemoNote className="mb-5">The demo password can&apos;t be changed, so it keeps working for everyone.</DemoNote> : null}
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault()
            const done = await password.run(() => api.post("/api/app/me/password", passwords), { success: "Password changed", refresh: false })
            if (done) setPasswords({ currentPassword: "", newPassword: "" })
          }}
        >
          <Field label="Current password" error={password.fields.currentPassword}>
            <input
              type="password"
              className={inputClass}
              value={passwords.currentPassword}
              onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
              autoComplete="current-password"
              required
              disabled={demo}
            />
          </Field>
          <Field label="New password" error={password.fields.newPassword}>
            <input
              type="password"
              className={inputClass}
              value={passwords.newPassword}
              onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
              autoComplete="new-password"
              minLength={8}
              required
              disabled={demo}
            />
          </Field>
          <div className="sm:col-span-2">
            <SaveButton pending={password.pending} disabled={demo}>
              Change password
            </SaveButton>
          </div>
        </form>
      </SettingsCard>
    </>
  )
}
