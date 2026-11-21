import Link from "next/link"

import { CodeBlock } from "@/components/docs/code"
import { Callout, DocsArticle, H2, H3, Param, Params, Table } from "@/components/docs/content"
import { docsMetadata } from "@/lib/docs/nav"
import { customLauncher, reactHook, settingsExample, spaSignInOut, unreadBadge } from "@/lib/docs/snippets"
import { widgetScriptUrl } from "@/lib/docs/urls"

export const metadata = docsMetadata("/docs/chat/javascript-api")

export default function JavaScriptApiPage() {
  return (
    <DocsArticle
      href="/docs/chat/javascript-api"
      lead="Once the chat script has run, window.RelayDesk lets your own code open the chat, fill in who the visitor is, and react when your team replies."
    >
      <H2 id="settings">Settings</H2>
      <p>
        To change how the chat starts, set <code>window.RelayDeskSettings</code> <em>before</em> the chat script tag. Everything in it is optional.
      </p>
      <CodeBlock lang="html" code={settingsExample(widgetScriptUrl())} />
      <Params>
        <Param name="token" type="string">
          Your widget key, if you can&apos;t put it on the script tag as <code>data-relaydesk</code> (Google Tag Manager, for example). The attribute wins when
          both are set.
        </Param>
        <Param name="user" type="object">
          <p>Who the visitor is, if you know:</p>
          <ul>
            <li>
              <code>name</code> and <code>email</code> fill in the chat&apos;s form, and are added to the customer&apos;s profile when it doesn&apos;t have them
              yet. Anyone can set these, so treat them as what the visitor told you.
            </li>
            <li>
              <code>id</code> and <code>hash</code> sign a visitor in, so their chats follow them between devices. The hash is made on your server; see{" "}
              <Link href="/docs/chat/identity-verification">Identity verification</Link>.
            </li>
          </ul>
        </Param>
        <Param name="hideLauncher" type="boolean" defaultValue="false">
          Hides the round chat button and the message previews next to it, for when you open the chat from your own button. See{" "}
          <Link href="/docs/chat/customize#your-own-button">Use your own button</Link>.
        </Param>
      </Params>

      <H2 id="methods">Methods</H2>
      <p>
        <code>window.RelayDesk</code> exists as soon as the script has run. With <code>defer</code>, that&apos;s just after your page&apos;s HTML has loaded.
      </p>
      <Table
        head={["Method", "What it does"]}
        rows={[
          [<code key="m">RelayDesk.open()</code>, "Opens the chat. Called before the chat has finished loading, it opens as soon as it's ready."],
          [<code key="m">RelayDesk.close()</code>, "Closes the chat window. The conversation carries on, and replies show as unread."],
          [<code key="m">RelayDesk.toggle()</code>, "Opens the chat if it's closed, closes it if it's open."],
          [
            <code key="m">RelayDesk.identify(user)</code>,
            "Tells the chat who the visitor is after the page has loaded, with the same fields as settings.user. Use it when someone signs in to a single-page app.",
          ],
          [
            <code key="m">RelayDesk.on(event, handler)</code>,
            <>
              Calls <code>handler</code> when something happens: see <Link href="#events">events</Link>.
            </>,
          ],
          [<code key="m">RelayDesk.off(event, handler)</code>, "Stops calling a handler you added with on()."],
          [<code key="m">RelayDesk.shutdown()</code>, "Removes the chat and forgets this browser's visitor, so the next person starts a new conversation. Call it when someone signs out."],
          [
            <code key="m">RelayDesk.boot(settings?)</code>,
            "Starts the chat again after shutdown(). Pass settings (like a new user) to change them; otherwise the ones from the page are used.",
          ],
        ]}
      />

      <H2 id="events">Events</H2>
      <Table
        head={["Event", "When", "Handler gets"]}
        rows={[
          [<code key="e">open</code>, "The chat window opened.", "Nothing"],
          [<code key="e">close</code>, "The chat window closed.", "Nothing"],
          [<code key="e">unread</code>, "The number of replies the visitor hasn't seen changed, including back to 0.", "The count, a number"],
        ]}
      />
      <p>
        There&apos;s also a browser event on <code>window</code>, <code>relaydesk:ready</code>, which fires once the chat button is on the page. It&apos;s the
        moment to add handlers if your code might run before the chat script:
      </p>
      <CodeBlock lang="js" code={unreadBadge} />

      <H2 id="examples">Examples</H2>
      <H3 id="open-from-a-link">Open the chat from a link</H3>
      <CodeBlock lang="html" code={`<a href="#chat" onclick="window.RelayDesk && window.RelayDesk.open(); return false;">Questions? Chat with us</a>`} />
      <H3 id="custom-button">Your own chat button</H3>
      <CodeBlock lang="html" code={customLauncher} />

      <H2 id="single-page-apps">Single-page apps</H2>
      <p>
        In React, Vue, Angular and similar apps, the page doesn&apos;t reload when someone signs in or out, so tell the chat yourself. Without this, the next person
        to use the same browser would see the previous person&apos;s chat until they reloaded.
      </p>
      <CodeBlock lang="js" code={spaSignInOut} />
      <p>In React, a small hook keeps it in step with your app&apos;s user:</p>
      <CodeBlock lang="tsx" title="use-relaydesk-user.ts" code={reactHook} />

      <H2 id="what-the-chat-collects">What the chat sends to your team</H2>
      <p>
        With each conversation, your team sees the page the visitor wrote from (its address and title), where they came from, and their browser. The chat keeps a
        signed visitor token in the browser&apos;s local storage so the conversation is still there when they come back. It sets no cookies.
      </p>
      <Callout type="note">
        The chat runs in its own frame from your RelayDesk address, so your page&apos;s styles can&apos;t break it and its styles can&apos;t leak into your page.
      </Callout>
    </DocsArticle>
  )
}
