import type { Metadata } from "next"

import { DocsShell } from "@/components/docs/docs-shell"
import { docsNav } from "@/lib/docs/nav"

import "./docs.css"

export const metadata: Metadata = {
  title: { template: "%s · RelayDesk Docs", default: "RelayDesk Docs" },
  description: "Guides for running support on RelayDesk, the website chat SDK, the REST API and webhooks.",
}

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell nav={docsNav()}>{children}</DocsShell>
}
