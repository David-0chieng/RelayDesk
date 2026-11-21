import type { Metadata } from "next"

import { BusinessHoursSettings } from "@/components/desk/settings/workspace-settings"
import { requireAdmin } from "@/lib/server/auth/dal"

export const metadata: Metadata = { title: "Business hours" }

export default async function BusinessHoursPage() {
  const session = await requireAdmin()
  return <BusinessHoursSettings settings={session.workspace.settings} timezone={session.workspace.timezone} />
}
