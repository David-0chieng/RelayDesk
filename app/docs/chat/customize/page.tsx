import Link from "next/link"

import { CodeBlock } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { customLauncher } from "@/lib/docs/snippets"
import { siteUrl, widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/chat/customize")

export default function CustomizePage() {
  const origin = siteUrl()
  return (
    <DocsArticle href="/docs/chat/customize" lead="Make the chat look like part of your site, open it from your own buttons, and decide which websites may show it.">
      <H2 id="appearance">Look and wording</H2>
      <p>
        Change these in <strong>Settings → Inboxes → Website chat → Appearance and behaviour</strong>. Changes reach your website within a minute, with no need
        to touch the snippet.
      </p>
      <Table
        head={["Setting", "What it changes"]}
        rows={[
          [<strong key="s">Colour</strong>, "The chat button, the header, and the visitor's messages. Text switches between dark and white to stay readable."],
          [<strong key="s">Position</strong>, "Bottom right or bottom left of the page."],
          [<strong key="s">Heading and Tagline</strong>, "The title at the top of the chat, and the line under it."],
          [<strong key="s">Welcome message</strong>, "The first message visitors see, before they write."],
          [<strong key="s">Usual reply time</strong>, "Shown under the heading, so people know how long to wait."],
          [
            <strong key="s">Ask for name and email</strong>,
            "A short form before the first message, so you can follow up by email if the visitor leaves. You can make the email required.",
          ],
        ]}
      />
      <p>
        On phones the chat opens full screen, and it follows your visitor&apos;s reduced-motion setting. Outside your business hours it says when you&apos;ll be
        back, and keeps taking messages.
      </p>

      <H2 id="your-own-button">Use your own button</H2>
      <p>
        Hide the round button with <code>hideLauncher</code>, then open the chat from anything on your page. If someone clicks before the chat has loaded, it opens
        as soon as it&apos;s ready.
      </p>
      <CodeBlock lang="html" code={customLauncher} />
      <p>
        To show an unread count on your button, listen for the <code>unread</code> event; there&apos;s an example in the{" "}
        <Link href="/docs/chat/javascript-api#events">JavaScript API</Link>.
      </p>

      <H2 id="chat-link">Share a chat link</H2>
      <p>
        Each website chat inbox also has a page of its own: the same chat, full screen, at <code>{origin}/widget/YOUR_WIDGET_KEY</code>. Find the link in the
        inbox&apos;s settings under <em>Open the chat as a customer would</em>. Use it where a script can&apos;t go: email signatures, social bios, QR codes on
        receipts, or a &ldquo;Contact us&rdquo; link in a mobile app.
      </p>

      <H2 id="allowed-websites">Allowed websites</H2>
      <p>
        Your widget key is public, so anyone could put your chat on their own site. To stop that, list your sites in <strong>Allowed websites</strong>, one per
        line. When the list is empty, every site is allowed.
      </p>
      <Table
        head={["Entry", "Allows"]}
        rows={[
          [<code key="e">https://shop.example.com</code>, "Exactly that address, with that scheme (and port, if it has one)."],
          [<code key="e">shop.example.com</code>, "That host name, over http or https."],
          [<code key="e">*.example.com</code>, "example.com and every subdomain of it, like shop.example.com or www.example.com."],
        ]}
      />
      <p>
        On any other site, the chat window says &ldquo;Chat isn&apos;t turned on for this website&rdquo; and no conversation can start. The chat link above always
        works.
      </p>

      <H2 id="content-security-policy">Content Security Policy</H2>
      <p>
        If your site sends a <code>Content-Security-Policy</code> header, add your RelayDesk address to these directives, alongside what you already allow:
      </p>
      <CodeBlock
        lang="text"
        code={`script-src  ${origin};
connect-src ${origin};
frame-src   ${origin};
img-src     ${origin};`}
      />
      <Table
        head={["Directive", "Why"]}
        rows={[
          [<code key="d">script-src</code>, "Loads widget.js."],
          [<code key="d">connect-src</code>, "Fetches the chat's colours and wording."],
          [<code key="d">frame-src</code>, "The chat itself runs in a frame from your RelayDesk address."],
          [<code key="d">img-src</code>, "Your teammates' photos in the message preview beside the button."],
        ]}
      />
      <H3 id="nonces">Nonces and inline styles</H3>
      <p>
        You don&apos;t need <code>&apos;unsafe-inline&apos;</code> for the chat. It styles its button with a constructed stylesheet, which a CSP doesn&apos;t
        block. If your policy uses nonces, put your nonce on the script tag. Older browsers without constructed stylesheets get a <code>&lt;style&gt;</code> tag
        that carries the same nonce:
      </p>
      <CodeBlock lang="html" code={`<script src="${widgetScriptUrl()}" data-relaydesk="YOUR_WIDGET_KEY" nonce="YOUR_PAGE_NONCE" defer></script>`} />
      <Callout type="note">
        Your CSP only covers your page. The chat window is a page on your RelayDesk address, with its own policy, so nothing else needs allowing.
      </Callout>
    </DocsArticle>
  )
}
