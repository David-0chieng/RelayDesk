import "server-only"

import { markdownPages } from "./content"
import { endpoints, webhookEvents } from "./api/spec"
import type { HttpMethod } from "./api/types"

/**
 * The docs' structure, like openrouter.ai/docs: tabs, then sections with icons, then pages and
 * collapsible groups. It drives the sidebar, breadcrumbs, previous/next links, search and llms.txt.
 * Page titles come from each page's frontmatter (or the API description), so they're written once.
 */

type ConfigItem =
  | string
  | { href: string; icon?: string; title?: string }
  | { group: string; icon?: string; href?: string; items: ConfigItem[] }
  | { endpoints: string }
  | { events: true }

interface ConfigSection {
  title: string
  icon: string
  items: ConfigItem[]
}

interface ConfigTab {
  id: string
  title: string
  icon: string
  href: string
  sections: ConfigSection[]
}

const i = (href: string, icon: string) => ({ href, icon })

const CONFIG: ConfigTab[] = [
  {
    id: "docs",
    title: "Docs",
    icon: "book",
    href: "/docs",
    sections: [
      {
        title: "Overview",
        icon: "compass",
        items: [i("/docs", "home"), i("/docs/quickstart", "rocket"), i("/docs/concepts", "sitemap"), i("/docs/faq", "help-circle")],
      },
      {
        title: "Channels",
        icon: "antenna",
        items: [
          i("/docs/channels", "plug"),
          i("/docs/channels/website-chat", "message-circle"),
          i("/docs/channels/email", "mail"),
          i("/docs/channels/whatsapp", "brand-whatsapp"),
          i("/docs/channels/messenger", "brand-messenger"),
          i("/docs/channels/instagram", "brand-instagram"),
        ],
      },
      {
        title: "Inbox",
        icon: "inbox",
        items: [
          i("/docs/inbox/conversations", "messages"),
          i("/docs/inbox/replies", "message-reply"),
          i("/docs/inbox/assignment", "user-check"),
          i("/docs/inbox/saved-replies", "bookmarks"),
          i("/docs/inbox/macros", "bolt"),
          i("/docs/inbox/labels-and-folders", "tags"),
          i("/docs/inbox/notifications", "bell"),
          i("/docs/inbox/keyboard-shortcuts", "keyboard"),
        ],
      },
      {
        title: "Automation",
        icon: "route",
        items: [
          i("/docs/automation/rules", "route"),
          i("/docs/automation/sla-policies", "hourglass"),
          i("/docs/automation/business-hours", "calendar-time"),
          i("/docs/automation/auto-resolve", "checks"),
        ],
      },
      {
        title: "Customers",
        icon: "users",
        items: [i("/docs/customers", "users"), i("/docs/customers/import-export", "file-import")],
      },
      {
        title: "Insights",
        icon: "chart-bar",
        items: [
          i("/docs/insights/analytics", "chart-bar"),
          i("/docs/insights/reports", "report-analytics"),
          i("/docs/insights/satisfaction", "mood-smile"),
          i("/docs/insights/metrics", "math-function"),
        ],
      },
      {
        title: "Help center",
        icon: "book-2",
        items: [i("/docs/help-center", "book-2"), i("/docs/help-center/articles", "article")],
      },
      {
        title: "Workspace",
        icon: "settings",
        items: [
          i("/docs/workspace/team", "users-group"),
          i("/docs/workspace/settings", "settings"),
          i("/docs/workspace/security", "shield-lock"),
          i("/docs/workspace/privacy", "lock"),
        ],
      },
      {
        title: "Self-hosting",
        icon: "server",
        items: [i("/docs/self-hosting", "cloud-upload"), i("/docs/self-hosting/environment", "variable"), i("/docs/self-hosting/demo", "app-window")],
      },
    ],
  },
  {
    id: "api",
    title: "API Reference",
    icon: "code",
    href: "/docs/api",
    sections: [
      {
        title: "API guides",
        icon: "code",
        items: [
          i("/docs/api", "book"),
          i("/docs/api/authentication", "key"),
          i("/docs/api/errors", "alert-triangle"),
          i("/docs/api/rate-limits", "gauge"),
          i("/docs/api/pagination", "list-numbers"),
          i("/docs/api/idempotency", "repeat-once"),
          i("/docs/api/request-ids", "fingerprint"),
        ],
      },
      {
        title: "Versioning",
        icon: "git-branch",
        items: [i("/docs/api/versioning", "git-branch"), i("/docs/changelog", "history")],
      },
      {
        title: "Webhooks",
        icon: "webhook",
        items: [
          i("/docs/webhooks", "webhook"),
          i("/docs/webhooks/signatures", "signature"),
          { group: "Events", icon: "broadcast", href: "/docs/webhooks/events", items: [{ events: true }] },
        ],
      },
      {
        title: "API reference",
        icon: "braces",
        items: [
          { group: "Workspace", href: "/docs/api/workspace", items: [{ endpoints: "workspace" }] },
          { group: "Conversations", href: "/docs/api/conversations", items: [{ endpoints: "conversations" }] },
          { group: "Messages", href: "/docs/api/messages", items: [{ endpoints: "messages" }] },
          { group: "Customers", href: "/docs/api/contacts", items: [{ endpoints: "contacts" }] },
        ],
      },
    ],
  },
  {
    id: "chat",
    title: "Website Chat",
    icon: "message-circle",
    href: "/docs/chat",
    sections: [
      {
        title: "Get started",
        icon: "rocket",
        items: [i("/docs/chat", "message-circle"), i("/docs/chat/install", "download")],
      },
      {
        title: "Platforms",
        icon: "app-window",
        items: [
          i("/docs/chat/platforms/html", "brand-html5"),
          i("/docs/chat/platforms/wordpress", "brand-wordpress"),
          i("/docs/chat/platforms/shopify", "shopping-bag"),
          i("/docs/chat/platforms/webflow", "brand-webflow"),
          i("/docs/chat/platforms/wix", "brand-wix"),
          i("/docs/chat/platforms/squarespace", "square"),
          i("/docs/chat/platforms/google-tag-manager", "brand-google"),
          i("/docs/chat/platforms/nextjs", "brand-nextjs"),
          i("/docs/chat/platforms/react", "brand-react"),
          i("/docs/chat/platforms/vue", "brand-vue"),
        ],
      },
      {
        title: "Customize",
        icon: "palette",
        items: [i("/docs/chat/customize", "palette"), i("/docs/chat/security", "shield")],
      },
      {
        title: "Developers",
        icon: "terminal-2",
        items: [
          i("/docs/chat/javascript-api", "code"),
          i("/docs/chat/identity-verification", "id-badge-2"),
          i("/docs/chat/single-page-apps", "app-window"),
          i("/docs/chat/troubleshooting", "tool"),
        ],
      },
    ],
  },
  {
    id: "cookbook",
    title: "Cookbook",
    icon: "chef-hat",
    href: "/docs/cookbook",
    sections: [
      {
        title: "Recipes",
        icon: "chef-hat",
        items: [
          i("/docs/cookbook", "chef-hat"),
          i("/docs/cookbook/contact-form", "forms"),
          i("/docs/cookbook/order-updates", "truck-delivery"),
          i("/docs/cookbook/sync-customers", "refresh"),
          i("/docs/cookbook/slack-alerts", "brand-slack"),
          i("/docs/cookbook/low-ratings", "mood-sad"),
          i("/docs/cookbook/vip-routing", "crown"),
          i("/docs/cookbook/nightly-export", "database-export"),
          i("/docs/cookbook/signed-in-chat", "login"),
        ],
      },
    ],
  },
]

/* ───────── Resolved navigation (serializable, for the sidebar) ───────── */

export interface NavLink {
  kind: "link"
  title: string
  href: string
  icon?: string
  method?: HttpMethod
}

export interface NavGroup {
  kind: "group"
  title: string
  icon?: string
  /** The group's own page, if any; listed first inside it. */
  href?: string
  items: NavLink[]
}

export interface NavSection {
  title: string
  icon: string
  items: (NavLink | NavGroup)[]
}

export interface NavTab {
  id: string
  title: string
  icon: string
  href: string
  sections: NavSection[]
}

/** One page in reading order, with where it sits. */
export interface NavEntry {
  href: string
  title: string
  tab: { id: string; title: string; href: string }
  section: string
  group?: string
  method?: HttpMethod
}

const warned = new Set<string>()

type Pages = ReturnType<typeof markdownPages>

/** A page's sidebar title, or null when there's nothing at that address yet (development only). */
function titleOf(pages: Pages, href: string, explicit?: string): string | null {
  const page = pages.get(href)
  const endpoint = endpoints.find((item) => item.href === href)
  const event = webhookEvents.find((item) => item.href === href)
  if (!page && !endpoint && !event) {
    const file = `content/docs${href.slice("/docs".length) || "/index"}.md`
    if (process.env.NODE_ENV === "production") throw new Error(`Docs navigation: there's no page at ${href}. Add ${file} or take it out of lib/docs/nav.ts.`)
    if (!warned.has(href)) {
      warned.add(href)
      console.warn(`[docs] ${href} is in the navigation but ${file} doesn't exist yet, so it's hidden.`)
    }
    return null
  }
  if (explicit) return explicit
  if (page) return page.sidebarTitle ?? page.title
  return endpoint ? endpoint.title : event!.name
}

const link = (href: string, title: string | null, extra: Partial<NavLink> = {}): NavLink[] => (title ? [{ kind: "link", href, title, ...extra }] : [])

function resolveItems(pages: Pages, items: ConfigItem[]): NavLink[] {
  return items.flatMap((item): NavLink[] => {
    if (typeof item === "string") return link(item, titleOf(pages, item))
    if ("endpoints" in item) {
      return endpoints
        .filter((endpoint) => endpoint.resource === item.endpoints)
        .map((endpoint) => ({ kind: "link", href: endpoint.href, title: endpoint.title, method: endpoint.method }))
    }
    if ("events" in item) return webhookEvents.map((event) => ({ kind: "link", href: event.href, title: event.name }))
    if ("group" in item) throw new Error("Docs navigation: groups can't be nested")
    return link(item.href, titleOf(pages, item.href, item.title), item.icon ? { icon: item.icon } : {})
  })
}

function buildNav(pages: Pages): NavTab[] {
  return CONFIG.map((tab) => ({
    id: tab.id,
    title: tab.title,
    icon: tab.icon,
    href: tab.href,
    sections: tab.sections
      .map((section) => ({
        title: section.title,
        icon: section.icon,
        items: section.items.flatMap((item): (NavLink | NavGroup)[] => {
          if (typeof item === "object" && "group" in item) {
            const items = [...(item.href ? link(item.href, titleOf(pages, item.href)) : []), ...resolveItems(pages, item.items)]
            return items.length ? [{ kind: "group", title: item.group, icon: item.icon, href: items[0]?.href === item.href ? item.href : undefined, items }] : []
          }
          return resolveItems(pages, [item])
        }),
      }))
      .filter((section) => section.items.length),
  }))
}

function flatten(nav: NavTab[]): NavEntry[] {
  return nav.flatMap((tab) =>
    tab.sections.flatMap((section) =>
      section.items.flatMap((item) => {
        const base = { tab: { id: tab.id, title: tab.title, href: tab.href }, section: section.title }
        if (item.kind === "link") return [{ ...base, href: item.href, title: item.title, method: item.method }]
        return item.items.map((link) => ({ ...base, group: item.title, href: link.href, title: link.title, method: link.method }))
      })
    )
  )
}

// Rebuilt only when the set of pages changes (markdownPages() returns the same Map until then): one
// page render asks for the navigation several times.
let memo: { pages: Pages; nav: NavTab[]; entries: NavEntry[] } | null = null

function state() {
  const pages = markdownPages()
  if (memo?.pages !== pages) {
    const nav = buildNav(pages)
    memo = { pages, nav, entries: flatten(nav) }
  }
  return memo
}

/** The tabs, sections, groups and pages, as the sidebar shows them. */
export const docsNav = (): NavTab[] => state().nav

/** Every page, in the order the sidebar lists them. */
export const docsEntries = (): NavEntry[] => state().entries

export function docsEntry(href: string) {
  return docsEntries().find((entry) => entry.href === href) ?? null
}

/** Previous and next pages within the same tab. */
export function docsNeighbours(href: string) {
  const all = docsEntries()
  const index = all.findIndex((entry) => entry.href === href)
  if (index < 0) return { previous: null, next: null }
  const sameTab = (entry: NavEntry | undefined) => (entry && entry.tab.id === all[index].tab.id ? entry : null)
  return { previous: sameTab(all[index - 1]), next: sameTab(all[index + 1]) }
}
