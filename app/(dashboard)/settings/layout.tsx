import { DeskPage } from "@/components/desk/desk-shell"
import { SettingsNav } from "@/components/desk/settings/settings-nav"

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeskPage title="Settings" description="Your profile, and how your workspace answers customers.">
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <SettingsNav />
        <div className="min-w-0 space-y-5">{children}</div>
      </div>
    </DeskPage>
  )
}
