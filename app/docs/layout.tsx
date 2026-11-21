import type { Metadata } from "next"

import { DocsShell } from "@/components/docs/docs-shell"

export const metadata: Metadata = {
  title: { template: "%s · RelayDesk Docs", default: "RelayDesk Docs" },
  description: "Add RelayDesk chat to your website, and connect your own systems with the REST API and webhooks.",
}

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell>{children}</DocsShell>
}
