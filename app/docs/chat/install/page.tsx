import Link from "next/link"

import { CodeBlock, CodeTabs } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Step, Steps, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { chatSnippet, gtmSnippet, nextAppRouter, nextPagesRouter, nuxtConfig, viteIndexHtml, wordpressEnqueue } from "@/lib/docs/snippets"
import { siteUrl, widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/chat/install")

export default function InstallPage() {
  const script = widgetScriptUrl()
  return (
    <DocsArticle
      href="/docs/chat/install"
      lead="The chat is one line of HTML. Paste it once, in the part of your site that appears on every page, and a chat button shows up in the corner."
    >
      <H2 id="your-snippet">Your snippet</H2>
      <p>
        Find it in <strong>Settings → Inboxes → Website chat</strong>, in the card called <em>Add the chat to your website</em>. It looks like this, with your
        widget key in place of <code>YOUR_WIDGET_KEY</code>:
      </p>
      <CodeBlock lang="html" code={chatSnippet(script)} />
      <ul>
        <li>
          Put it just before <code>&lt;/body&gt;</code>. Thanks to <code>defer</code> it loads after your page, so it doesn&apos;t slow anything down.
        </li>
        <li>
          The widget key is public: it only lets people chat with you, so it&apos;s fine in your HTML. It is <em>not</em> an API key.
        </li>
        <li>
          Want separate chats for separate sites or brands? Add another inbox in <strong>Settings → Inboxes → Add an inbox → Website chat</strong>; each has its
          own key, look and team.
        </li>
      </ul>
      <Callout type="tip" title="Try it before you install it">
        The same card has a link, <em>Open the chat as a customer would</em>. It&apos;s a full-page chat at <code>{siteUrl()}/widget/…</code> that you can also
        share in emails, your social bios or a QR code.
      </Callout>

      <H2 id="html">Any website</H2>
      <p>
        If you edit your site&apos;s HTML yourself, paste the snippet before <code>&lt;/body&gt;</code> in your shared layout or footer template, the file every page
        uses. On a static site with separate pages, add it to each page.
      </p>

      <H2 id="wordpress">WordPress</H2>
      <p>The simplest way is the free WPCode plugin, which keeps the snippet safe when you change or update your theme.</p>
      <Steps>
        <Step title="Install WPCode">
          <p>
            In your WordPress admin, go to <strong>Plugins → Add New Plugin</strong>, search for <em>WPCode</em>, then choose <strong>Install Now</strong> and{" "}
            <strong>Activate</strong>.
          </p>
        </Step>
        <Step title="Open Header & Footer">
          <p>
            Go to <strong>Code Snippets → Header &amp; Footer</strong>.
          </p>
        </Step>
        <Step title="Paste into the Footer box and save">
          <p>
            Paste your snippet into <strong>Footer</strong> (it&apos;s printed just above <code>&lt;/body&gt;</code>), then choose <strong>Save Changes</strong>.
          </p>
        </Step>
      </Steps>
      <H3 id="wordpress-theme">From a theme or plugin</H3>
      <p>
        Developers can load the chat the WordPress way instead. Use a child theme, since a theme update replaces the parent theme&apos;s files. Passing the key in{" "}
        <code>RelayDeskSettings</code> keeps it working with plugins that rewrite script tags.
      </p>
      <CodeBlock lang="php" title="functions.php" code={wordpressEnqueue(script)} />
      <Callout type="note">
        Caching and speed plugins, like WP Rocket or LiteSpeed Cache, can delay scripts until someone scrolls or taps, or merge them into one file. If the chat
        button is late or missing, exclude <code>widget.js</code> from &ldquo;delay JavaScript&rdquo; and &ldquo;combine JavaScript&rdquo;, then clear the cache.
      </Callout>

      <H2 id="shopify">Shopify</H2>
      <Steps>
        <Step title="Open your theme's code">
          <p>
            In Shopify admin, go to <strong>Online Store → Themes</strong>. Next to your current theme, open the <strong>⋯</strong> menu and choose{" "}
            <strong>Edit code</strong>.
          </p>
        </Step>
        <Step title="Edit theme.liquid">
          <p>
            Under <strong>Layout</strong>, open <code>theme.liquid</code>. Find the closing <code>&lt;/body&gt;</code> tag near the end and paste your snippet just
            above it.
          </p>
        </Step>
        <Step title="Save">
          <p>
            Choose <strong>Save</strong>. The chat appears on every page of your store, but not on Shopify&apos;s own checkout pages.
          </p>
        </Step>
      </Steps>
      <Callout type="note">If you switch to a new theme later, add the snippet to the new theme&apos;s theme.liquid too.</Callout>

      <H2 id="webflow">Webflow</H2>
      <Steps>
        <Step title="Open your site settings">
          <p>
            In Webflow, open <strong>Site settings → Custom code</strong>.
          </p>
        </Step>
        <Step title="Paste into Footer code">
          <p>
            Paste your snippet into <strong>Footer code</strong> (it goes before <code>&lt;/body&gt;</code> on every page) and choose <strong>Save changes</strong>.
          </p>
        </Step>
        <Step title="Publish">
          <p>Custom code only runs on the published site, not in the Designer, so publish to see the chat.</p>
        </Step>
      </Steps>
      <p>
        To show the chat on a single page instead, use that page&apos;s <strong>Page settings → Custom code → Before &lt;/body&gt; tag</strong>.
      </p>

      <H2 id="wix">Wix</H2>
      <Steps>
        <Step title="Add custom code">
          <p>
            In your site&apos;s dashboard, go to <strong>Settings → Custom Code</strong> (under <em>Development &amp; integrations</em>) and choose{" "}
            <strong>+ Add Custom Code</strong>.
          </p>
        </Step>
        <Step title="Paste and choose where it goes">
          <p>Paste your snippet and give it a name, like &ldquo;RelayDesk chat&rdquo;. Then set:</p>
          <ul>
            <li>
              <strong>Add Code to Pages:</strong> All pages
            </li>
            <li>
              <strong>Place Code in:</strong> Body - end
            </li>
          </ul>
        </Step>
        <Step title="Apply">
          <p>
            Choose <strong>Apply</strong>. Wix only runs custom code on a published site with a connected domain.
          </p>
        </Step>
      </Steps>

      <H2 id="squarespace">Squarespace</H2>
      <Steps>
        <Step title="Open Code Injection">
          <p>
            In Squarespace 7.1, open the <strong>Pages</strong> panel and choose <strong>Custom Code</strong> at the bottom, then <strong>Code Injection</strong>. On
            7.0 sites, it&apos;s under <strong>Pages → Website Tools → Code Injection</strong>.
          </p>
        </Step>
        <Step title="Paste into Footer and save">
          <p>
            Paste your snippet into the <strong>Footer</strong> box and choose <strong>Save</strong>.
          </p>
        </Step>
      </Steps>
      <p>Code Injection needs a Core, Plus or Advanced plan, and doesn&apos;t run on checkout pages.</p>

      <H2 id="google-tag-manager">Google Tag Manager</H2>
      <Steps>
        <Step title="Create a Custom HTML tag">
          <p>
            In your container, go to <strong>Tags → New → Tag Configuration → Custom HTML</strong> and paste this version of the snippet, with your widget key:
          </p>
          <CodeBlock lang="html" code={gtmSnippet(script)} />
          <p>Tag Manager adds scripts after the page has loaded, so this version passes the key in a setting rather than on the script tag.</p>
        </Step>
        <Step title="Fire it on all pages">
          <p>
            Under <strong>Triggering</strong>, choose <strong>All Pages</strong>, then <strong>Save</strong>.
          </p>
        </Step>
        <Step title="Publish">
          <p>
            Choose <strong>Submit</strong>, then <strong>Publish</strong>. Use <strong>Preview</strong> first if you want to check it on your site.
          </p>
        </Step>
      </Steps>

      <H2 id="nextjs">Next.js</H2>
      <p>
        Use the <code>Script</code> component in your root layout, so the chat loads once and stays open while people move between pages.{" "}
        <code>strategy=&quot;lazyOnload&quot;</code> waits until the browser is idle, which is what Next.js recommends for chat widgets. Custom attributes like{" "}
        <code>data-relaydesk</code> are passed through to the script tag.
      </p>
      <CodeTabs
        syncKey="next-router"
        tabs={[
          { label: "App Router · app/layout.tsx", lang: "tsx", code: nextAppRouter(script) },
          { label: "Pages Router · pages/_app.tsx", lang: "tsx", code: nextPagesRouter(script) },
        ]}
      />

      <H2 id="single-page-apps">React, Vue and other single-page apps</H2>
      <p>
        Add the snippet to the HTML page your app is served from: <code>index.html</code> in Vite, Create React App, Vue, Angular or Svelte projects. The chat
        survives route changes on its own, so there&apos;s nothing to do on navigation.
      </p>
      <CodeTabs
        syncKey={null}
        tabs={[
          { label: "index.html (Vite, React, Vue)", lang: "html", code: viteIndexHtml(script) },
          { label: "Nuxt · nuxt.config.ts", lang: "ts", code: nuxtConfig(script) },
        ]}
      />
      <p>
        When people sign in or out of your app, tell the chat: see <Link href="/docs/chat/javascript-api#single-page-apps">single-page apps</Link> in the JavaScript
        API.
      </p>

      <H2 id="check-it-works">Check it works</H2>
      <p>Open your site in a private window, so you&apos;re a brand-new visitor, and send a message. Within a second or two it should appear in your inbox.</p>

      <H2 id="troubleshooting">Troubleshooting</H2>
      <p>
        Open your browser&apos;s developer console (<kbd>F12</kbd>) on your site. The chat explains most problems there, in messages that start with{" "}
        <code>RelayDesk:</code>.
      </p>
      <Table
        head={["What you see", "What to do"]}
        rows={[
          [
            <>
              <code>add data-relaydesk=&quot;&lt;widget key&gt;&quot;</code>
            </>,
            "The script tag lost its key. Paste the snippet again, or pass the key as RelayDeskSettings.token (see the Tag Manager version).",
          ],
          [
            <>
              <code>the chat widget couldn&apos;t load (status 404)</code>
            </>,
            "The widget key is wrong, or the inbox is turned off or deleted. Copy the snippet again from the inbox's settings.",
          ],
          [
            "“Chat isn't turned on for this website” in the chat window",
            <>
              Your site isn&apos;t in the inbox&apos;s <strong>Allowed websites</strong>. Add it, or leave the list empty. See{" "}
              <Link href="/docs/chat/customize#allowed-websites">Allowed websites</Link>.
            </>,
          ],
          [
            "Errors mentioning Content Security Policy",
            <>
              Your site limits where scripts and frames can come from. Add RelayDesk to it: see <Link href="/docs/chat/customize#content-security-policy">CSP</Link>.
            </>,
          ],
          [
            "Nothing at all, and no RelayDesk messages",
            "The snippet isn't on the page. View the page source and search for widget.js; if it's missing, check it was saved and published, and clear any site cache.",
          ],
          [
            "The button appears only after a click or scroll",
            "A speed plugin is delaying scripts. Exclude widget.js from it (see the WordPress note above).",
          ],
        ]}
      />
    </DocsArticle>
  )
}
