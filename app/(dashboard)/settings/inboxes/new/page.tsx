import type { Metadata } from "next"

import { NewInbox } from "@/components/desk/settings/inbox-settings"
import { requireAdmin } from "@/lib/server/auth/dal"

export const metadata: Metadata = { title: "Add an inbox" }

export default async function NewInboxPage() {
  await requireAdmin()
  return <NewInbox />
}
