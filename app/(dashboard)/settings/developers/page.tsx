import type { Metadata } from "next"

import { DeveloperSettings } from "@/components/desk/settings/developer-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { appUrl } from "@/lib/server/env"
import { listWebhooks } from "@/lib/server/services/admin"
import { listApiKeys } from "@/lib/server/services/developer"

export const metadata: Metadata = { title: "API & webhooks" }

export default async function DevelopersPage() {
  const session = await requireAdmin()
  const [keys, webhooks] = await Promise.all([listApiKeys(session.workspace.id), listWebhooks(session.workspace.id)])
  return <DeveloperSettings keys={keys} webhooks={webhooks} baseUrl={appUrl()} />
}
