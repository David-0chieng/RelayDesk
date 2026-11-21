import "server-only"

import { notFound } from "next/navigation"
import { cache } from "react"

import { getSession } from "./auth/session"
import { helpCenterBySlug } from "./services/help-center"

/**
 * The help center behind /help/<slug>, or null. While it's turned off, only signed-in members of
 * that workspace can open it (as a preview).
 */
export const helpCenterAccess = cache(async (slug: string) => {
  const center = await helpCenterBySlug(slug)
  if (!center) return null
  if (center.enabled) return { ...center, preview: false }
  const session = await getSession()
  return session?.workspace.id === center.workspaceId ? { ...center, preview: true } : null
})

/**
 * For pages: the help center or a 404. Every page checks, not just the layout, because layouts
 * don't run again on client-side navigation.
 */
export async function requireHelpCenter(slug: string) {
  const center = await helpCenterAccess(slug)
  if (!center) notFound()
  return center
}
