import Link from "next/link"
import { IconApi, IconBrandWordpress, IconCode, IconKey, IconMessageCircle, IconShieldCheck, IconWebhook } from "@tabler/icons-react"

import { CodeBlock } from "@/components/docs/code"
import { Card, Cards, DocsArticle, H2, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { apiBaseUrl, siteUrl, widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs")

export default function DocsOverview() {
  return (
    <DocsArticle href="/docs" lead="Put live chat on your website, and connect RelayDesk to the rest of your business: your shop, your CRM, your own app.">
      <Cards columns={3}>
        <Card href="/docs/chat/install" title="Website chat" icon={<IconMessageCircle />}>
          One script tag adds a chat button to every page. Works with WordPress, Shopify, Webflow, Wix and anything else.
        </Card>
        <Card href="/docs/api" title="REST API" icon={<IconApi />}>
          Read and update conversations and customers from your own servers, with scoped API keys.
        </Card>
        <Card href="/docs/webhooks" title="Webhooks" icon={<IconWebhook />}>
          Get a signed HTTP request the moment a message arrives, a conversation is resolved or a customer rates you.
        </Card>
      </Cards>

      <H2 id="how-it-fits-together">How it fits together</H2>
      <p>
        Customers write to you from your website&apos;s chat, email, WhatsApp, Instagram or Facebook. Each conversation lands in your shared inbox, where your team
        replies, assigns and resolves it. The developer tools sit around that inbox:
      </p>
      <ul>
        <li>
          <strong>The chat script</strong> runs on your website. It shows the chat button, and can tell RelayDesk who the visitor is when they&apos;re signed in to your
          site.
        </li>
        <li>
          <strong>The REST API</strong> is for your servers. Use it to open a conversation when someone fills in a form, reply from another system, tag conversations,
          or keep customer profiles in sync with your CRM.
        </li>
        <li>
          <strong>Webhooks</strong> go the other way: RelayDesk calls your server when something happens, so you don&apos;t have to keep asking.
        </li>
      </ul>

      <H2 id="your-addresses">Your addresses</H2>
      <p>Every example in these docs uses this RelayDesk&apos;s own addresses, so you can paste them as they are.</p>
      <Table
        head={["What", "Address"]}
        rows={[
          ["Dashboard", <code key="a">{siteUrl()}</code>],
          ["REST API", <code key="b">{apiBaseUrl()}</code>],
          ["Chat script", <code key="c">{widgetScriptUrl()}</code>],
        ]}
      />

      <H2 id="start-here">Start here</H2>
      <Cards>
        <Card href="/docs/quickstart" title="Quickstart" icon={<IconCode />}>
          Chat on your site, your first API call and your first webhook, in about ten minutes.
        </Card>
        <Card href="/docs/chat/install#wordpress" title="Install on WordPress" icon={<IconBrandWordpress />}>
          Step by step with the free WPCode plugin, or in your theme.
        </Card>
        <Card href="/docs/api/authentication" title="Create an API key" icon={<IconKey />}>
          Choose what the key can do, when it expires, and keep it safe.
        </Card>
        <Card href="/docs/chat/identity-verification" title="Identity verification" icon={<IconShieldCheck />}>
          Prove who signed-in visitors are, so nobody can chat as someone else.
        </Card>
      </Cards>

      <H2 id="a-first-request">A first request</H2>
      <p>
        With an API key from <strong>Settings → API &amp; webhooks</strong>, this returns your workspace, its inboxes and your teammates:
      </p>
      <CodeBlock lang="bash" code={`curl ${apiBaseUrl()} \\\n  -H "Authorization: Bearer $RELAYDESK_API_KEY"`} />
      <p>
        Next, read how <Link href="/docs/api/authentication">authentication</Link> works, or go straight to the <Link href="/docs/api/conversations">conversations reference</Link>.
      </p>
    </DocsArticle>
  )
}
