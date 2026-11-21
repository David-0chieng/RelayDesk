import { JsonExample, RequestExample } from "@/components/docs/code"
import { ApiEndpoint, ChildParams, DocsArticle, Param, Params } from "@/components/docs/content"
import { exampleWorkspace } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/workspace")

export default function WorkspacePage() {
  return (
    <DocsArticle
      href="/docs/api/workspace"
      wide
      lead="One call that tells you which workspace a key belongs to, and lists the inboxes, teammates, teams and labels whose IDs the other endpoints use."
    >
      <ApiEndpoint
        id="retrieve"
        title="Get the workspace"
        method="GET"
        path="/v1"
        permission="Any valid key"
        examples={
          <>
            <RequestExample request={{ method: "GET", path: "" }} />
            <JsonExample value={exampleWorkspace} />
          </>
        }
      >
        <p>
          Use it to check a key works, to see its permissions and expiry, and to look up the IDs you need elsewhere: the <code>inboxId</code> to start a
          conversation in, the <code>assigneeId</code> of a teammate, or a label. These change rarely, so it&apos;s fine to cache the answer for a few minutes.
        </p>
        <p>There are no parameters.</p>
        <Params title="Returns">
          <Param name="workspace" type="object">
            Your workspace.
            <ChildParams>
              <Param name="id" type="string" />
              <Param name="name" type="string" />
              <Param name="timezone" type="string">
                An IANA timezone, like <code>Africa/Nairobi</code>. Business hours and reports use it.
              </Param>
            </ChildParams>
          </Param>
          <Param name="apiKey" type="object">
            The key that made this request.
            <ChildParams>
              <Param name="id" type="string" />
              <Param name="name" type="string" />
              <Param name="permissions" type="object">
                The access level for each kind of data: <code>{`{ "conversations": "write", "contacts": "read" }`}</code>. Levels are <code>none</code>,{" "}
                <code>read</code> and <code>write</code>.
              </Param>
              <Param name="expiresAt" type="string | null">
                When the key stops working, or <code>null</code> if it doesn&apos;t expire.
              </Param>
            </ChildParams>
          </Param>
          <Param name="inboxes" type="array">
            Every inbox, with <code>id</code>, <code>name</code>, <code>channel</code> (<code>widget</code>, <code>email</code>, <code>whatsapp</code>,{" "}
            <code>messenger</code> or <code>instagram</code>) and <code>enabled</code>.
          </Param>
          <Param name="teammates" type="array">
            Everyone in the workspace, with <code>id</code>, <code>name</code>, <code>email</code>, <code>role</code> (<code>admin</code> or <code>agent</code>)
            and <code>availability</code> (<code>online</code>, <code>busy</code> or <code>offline</code>, as they set it).
          </Param>
          <Param name="teams" type="array">
            Teams, with <code>id</code> and <code>name</code>.
          </Param>
          <Param name="labels" type="array">
            Labels, with <code>id</code>, <code>name</code> and <code>color</code> (a hex colour).
          </Param>
        </Params>
      </ApiEndpoint>
    </DocsArticle>
  )
}
