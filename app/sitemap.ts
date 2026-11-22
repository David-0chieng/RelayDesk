import type { MetadataRoute } from "next"

import { docsEntries } from "@/lib/docs/nav"
import { siteUrl } from "@/lib/docs/urls"

/** The public pages search engines should know about: the home page and every docs page. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl()
  return [
    { url: base, changeFrequency: "monthly", priority: 1 },
    ...docsEntries().map((entry) => ({
      url: `${base}${entry.href}`,
      changeFrequency: "weekly" as const,
      priority: entry.href === "/docs" ? 0.9 : entry.tab.id === "api" ? 0.7 : 0.6,
    })),
  ]
}
