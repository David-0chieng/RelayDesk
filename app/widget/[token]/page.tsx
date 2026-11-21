import type { Metadata, Viewport } from "next"
import { notFound } from "next/navigation"

import { WidgetApp } from "@/components/widget/widget-app"
import { loadWorkspace } from "@/lib/server/services/context"
import { widgetConfig, widgetInbox } from "@/lib/server/services/widget"

export const dynamic = "force-dynamic"

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
}

async function load(token: string) {
  const inbox = await widgetInbox(token)
  if (!inbox || !inbox.enabled) return null
  const workspace = await loadWorkspace(inbox.workspaceId)
  return { config: widgetConfig(inbox), workspaceName: workspace.name }
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const data = await load((await params).token)
  return {
    title: { absolute: data ? `Chat with ${data.workspaceName}` : "Chat" },
    robots: { index: false, follow: false },
  }
}

/** The chat window. Websites show it in an iframe via /widget.js; it also works as a shareable chat link. */
export default async function WidgetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const data = await load(token)
  if (!data) notFound()
  return (
    <WidgetApp
      token={token}
      initialLook={{ color: data.config.color, title: data.config.title, subtitle: data.config.subtitle, workspaceName: data.workspaceName }}
    />
  )
}
