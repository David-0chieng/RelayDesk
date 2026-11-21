import { DeskProvider } from "@/components/desk/desk-provider"
import { DeskShell } from "@/components/desk/desk-shell"
import { bootstrap, contextFor } from "@/lib/server/app-context"
import { requireAgent } from "@/lib/server/auth/dal"

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await requireAgent()
  const data = await bootstrap(await contextFor(session))
  return (
    <DeskProvider bootstrap={data}>
      <DeskShell>{children}</DeskShell>
    </DeskProvider>
  )
}
