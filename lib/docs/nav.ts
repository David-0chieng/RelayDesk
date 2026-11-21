import type { Metadata } from "next"

/** The docs' table of contents: drives the sidebar, search, and previous/next links. */
export interface DocsPage {
  title: string
  href: string
  description: string
  /** Extra words people search for that aren't in the title or description. */
  keywords?: string
}

export interface DocsSection {
  title: string
  pages: DocsPage[]
}

export const DOCS_NAV: DocsSection[] = [
  {
    title: "Get started",
    pages: [
      { title: "Overview", href: "/docs", description: "What you can build with RelayDesk: website chat, the REST API and webhooks.", keywords: "introduction home start" },
      {
        title: "Quickstart",
        href: "/docs/quickstart",
        description: "Put chat on your website, make your first API call and receive your first webhook.",
        keywords: "tutorial first steps getting started hello world",
      },
    ],
  },
  {
    title: "Website chat",
    pages: [
      {
        title: "Install the chat",
        href: "/docs/chat/install",
        description: "Add the chat to any website: plain HTML, WordPress, Shopify, Webflow, Wix, Squarespace, Google Tag Manager, Next.js, React and Vue.",
        keywords: "widget snippet embed script tag theme.liquid wpcode gtm nextjs react vue nuxt install setup",
      },
      {
        title: "JavaScript API",
        href: "/docs/chat/javascript-api",
        description: "Open and close the chat, pass visitor details and react to unread messages from your own code.",
        keywords: "RelayDesk.open close toggle identify on off shutdown boot RelayDeskSettings events unread hideLauncher spa single page app",
      },
      {
        title: "Identity verification",
        href: "/docs/chat/identity-verification",
        description: "Let your website vouch for signed-in customers with an HMAC signature, so their chats follow them between devices.",
        keywords: "hmac user hash signed in login logout secure verified identity key impersonation",
      },
      {
        title: "Customize and secure",
        href: "/docs/chat/customize",
        description: "Use your own launcher button, share a chat link, restrict which websites can show the chat, and set up a Content Security Policy.",
        keywords: "custom button launcher colour color position chat link qr allowed websites origins domains csp content security policy nonce",
      },
    ],
  },
  {
    title: "REST API",
    pages: [
      {
        title: "Introduction",
        href: "/docs/api",
        description: "Base URL, requests and responses, and the conventions every endpoint follows.",
        keywords: "rest json base url http methods timestamps ids versioning",
      },
      {
        title: "Authentication",
        href: "/docs/api/authentication",
        description: "Create API keys, choose their permissions and expiry, roll and revoke them, and keep them safe.",
        keywords: "api key secret bearer token authorization permissions scopes read write expire expiry rotate roll revoke leak secret scanning rdk_",
      },
      {
        title: "Errors",
        href: "/docs/api/errors",
        description: "HTTP status codes, the error object and every error code the API returns.",
        keywords: "error codes 400 401 403 404 409 422 429 500 validation_failed invalid_api_key insufficient_permissions",
      },
      {
        title: "Rate limits",
        href: "/docs/api/rate-limits",
        description: "300 requests a minute per key, the headers that tell you where you stand, and how to back off.",
        keywords: "429 too many requests throttling retry-after x-ratelimit-limit remaining reset backoff",
      },
      {
        title: "Pagination",
        href: "/docs/api/pagination",
        description: "Page through conversations and customers, and load a conversation's messages in batches.",
        keywords: "page pageSize total hasMore before cursor limit",
      },
      {
        title: "Idempotent requests",
        href: "/docs/api/idempotency",
        description: "Retry POST requests safely with an Idempotency-Key header, without doing the same thing twice.",
        keywords: "idempotency-key retries duplicate double send network error replay idempotent-replayed",
      },
      {
        title: "Request IDs and logs",
        href: "/docs/api/request-ids",
        description: "Find any request in your request log by its ID, and what to send us when you need help.",
        keywords: "request-id debugging logs support troubleshooting",
      },
    ],
  },
  {
    title: "API reference",
    pages: [
      {
        title: "Workspace",
        href: "/docs/api/workspace",
        description: "Who the key belongs to, plus the inboxes, teammates, teams and labels you'll refer to in other calls.",
        keywords: "me whoami inboxes teammates agents teams labels",
      },
      {
        title: "Conversations",
        href: "/docs/api/conversations",
        description: "List, search, start, read and update conversations: status, assignee, team, priority, labels and snoozing.",
        keywords: "tickets threads assign resolve close reopen snooze priority labels tags start outgoing email whatsapp template",
      },
      {
        title: "Messages",
        href: "/docs/api/messages",
        description: "Read a conversation's messages and reply to the customer or leave an internal note.",
        keywords: "reply send note private comment attachments",
      },
      {
        title: "Customers",
        href: "/docs/api/contacts",
        description: "Create, search, update and delete customer profiles, with your own IDs and custom fields.",
        keywords: "contacts people users profiles custom attributes fields identifier crm sync delete gdpr",
      },
    ],
  },
  {
    title: "Webhooks",
    pages: [
      {
        title: "Receive webhooks",
        href: "/docs/webhooks",
        description: "Get a signed HTTP POST when things happen in your workspace, and handle retries and duplicates.",
        keywords: "callbacks events endpoint notifications retries delivery",
      },
      {
        title: "Verify signatures",
        href: "/docs/webhooks/signatures",
        description: "Check that a webhook really came from RelayDesk with its HMAC-SHA256 signature.",
        keywords: "hmac sha256 signature verify secret whsec timestamp replay express flask laravel rails go",
      },
      {
        title: "Event types",
        href: "/docs/webhooks/events",
        description: "Every event RelayDesk sends, with an example payload for each.",
        keywords: "message_created conversation_created conversation_updated conversation_resolved contact_created contact_updated csat_submitted ping payload",
      },
    ],
  },
  {
    title: "Resources",
    pages: [
      {
        title: "Changelog",
        href: "/docs/changelog",
        description: "What changed in the API, webhooks and website chat, and how we handle breaking changes.",
        keywords: "versioning release notes updates deprecation",
      },
    ],
  },
]

export const DOCS_PAGES: (DocsPage & { section: string })[] = DOCS_NAV.flatMap((section) => section.pages.map((page) => ({ ...page, section: section.title })))

export function docsPage(href: string) {
  const page = DOCS_PAGES.find((item) => item.href === href)
  if (!page) throw new Error(`${href} isn't in the docs navigation.`)
  return page
}

/** The pages before and after this one, in reading order. */
export function docsNeighbours(href: string) {
  const index = DOCS_PAGES.findIndex((page) => page.href === href)
  return { previous: index > 0 ? DOCS_PAGES[index - 1] : null, next: index >= 0 && index < DOCS_PAGES.length - 1 ? DOCS_PAGES[index + 1] : null }
}

/** Title and description for a page's metadata, from the navigation. */
export function docsMetadata(href: string): Metadata {
  const page = docsPage(href)
  return { title: href === "/docs" ? { absolute: "RelayDesk Docs" } : page.title, description: page.description }
}
