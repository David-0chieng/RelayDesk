import Link from "next/link"

import { JsonExample, RequestExample } from "@/components/docs/code"
import { ApiEndpoint, Callout, DocsArticle, EndpointList, ObjectSection, Param, Params } from "@/components/docs/content"
import { EXAMPLE_IDS, exampleContact, exampleContactDetail, exampleContactList } from "@/lib/docs/examples"
import { docsMetadata } from "@/lib/docs/nav"

export const metadata = docsMetadata("/docs/api/contacts")

export default function ContactsPage() {
  return (
    <DocsArticle
      href="/docs/api/contacts"
      wide
      lead="A customer is a person who has talked to you, or whom you've added. Keep their profiles in step with your own systems, with your IDs and your fields."
    >
      <p>
        Customers are called contacts in the API&apos;s paths and webhook events. Every channel a person uses, from website chat to WhatsApp, is joined to one
        customer, so their whole history is in one place.
      </p>
      <EndpointList
        items={[
          { method: "GET", path: "/v1/contacts", title: "List customers", href: "#list" },
          { method: "POST", path: "/v1/contacts", title: "Create a customer", href: "#create" },
          { method: "GET", path: "/v1/contacts/:id", title: "Get a customer", href: "#retrieve" },
          { method: "PATCH", path: "/v1/contacts/:id", title: "Update a customer", href: "#update" },
          { method: "DELETE", path: "/v1/contacts/:id", title: "Delete a customer", href: "#delete" },
        ]}
      />

      <ObjectSection id="the-customer-object" title="The customer object" example={<JsonExample title="The customer object" value={exampleContact} />}>
        <Params title="Attributes">
          <Param name="id" type="string">
            RelayDesk&apos;s ID for the customer.
          </Param>
          <Param name="name" type="string">
            Can be empty for website visitors who haven&apos;t said who they are.
          </Param>
          <Param name="email" type="string | null">
            Stored in lower case.
          </Param>
          <Param name="phone" type="string | null">
            Digits, with a leading <code>+</code> when there&apos;s a country code.
          </Param>
          <Param name="identifier" type="string | null">
            Your ID for this customer, from your own database. No two customers share one. Website visitors signed in with{" "}
            <Link href="/docs/chat/identity-verification">identity verification</Link> are matched to the customer with their ID.
          </Param>
          <Param name="company" type="string" />
          <Param name="location" type="string" />
          <Param name="avatarUrl" type="string | null">
            Their picture, when the channel shares one.
          </Param>
          <Param name="customAttributes" type="object">
            Your own fields, as text: up to 30, with names up to 40 characters and values up to 500. Your team sees them on the customer&apos;s profile.
          </Param>
          <Param name="blocked" type="boolean">
            Messages from blocked customers are kept, but arrive in resolved conversations without notifying anyone or sending automatic replies. You can&apos;t
            start conversations with them.
          </Param>
          <Param name="createdAt" type="string" />
          <Param name="lastActivityAt" type="string | null">
            When they last wrote to you.
          </Param>
        </Params>
      </ObjectSection>

      <ApiEndpoint
        id="list"
        title="List customers"
        method="GET"
        path="/v1/contacts"
        permission="contacts:read"
        examples={
          <>
            <RequestExample title="Search" request={{ method: "GET", path: "/contacts", query: { q: "kahawa", pageSize: 10 } }} />
            <RequestExample title="Find by your ID" request={{ method: "GET", path: "/contacts", query: { identifier: "4821" } }} />
            <JsonExample value={exampleContactList} />
          </>
        }
      >
        <p>
          A <Link href="/docs/api/pagination">page</Link> of customers. Each also has <code>conversationCount</code> and <code>openCount</code>: how many
          conversations they&apos;ve had, and how many aren&apos;t resolved.
        </p>
        <p>
          To find one customer, use <code>identifier</code> or <code>email</code>: they match exactly, so you get one result or none. That&apos;s the way to check
          whether someone exists before you create them.
        </p>
        <Params title="Query parameters">
          <Param name="q" type="string">
            Search names, emails, phone numbers and companies.
          </Param>
          <Param name="identifier" type="string">
            Exactly this ID of yours.
          </Param>
          <Param name="email" type="string">
            Exactly this email, in any case.
          </Param>
          <Param name="sort" type="string" defaultValue="recent">
            <code>recent</code> (latest activity first), <code>name</code> or <code>newest</code> (most recently added).
          </Param>
          <Param name="page" type="integer" defaultValue="1" />
          <Param name="pageSize" type="integer" defaultValue="25">
            1 to 100.
          </Param>
        </Params>
      </ApiEndpoint>

      <ApiEndpoint
        id="create"
        title="Create a customer"
        method="POST"
        path="/v1/contacts"
        permission="contacts:write"
        examples={
          <>
            <RequestExample
              request={{
                method: "POST",
                path: "/contacts",
                body: {
                  name: "Amina Hassan",
                  email: "amina@example.com",
                  phone: "+254 712 345 678",
                  identifier: "4821",
                  company: "Kahawa Roasters",
                  customAttributes: { plan: "wholesale" },
                },
              }}
            />
            <JsonExample title="Response · 201 Created" value={{ ...exampleContact, location: "", customAttributes: { plan: "wholesale" }, createdAt: "2026-11-21T09:32:04.357Z", lastActivityAt: null }} />
          </>
        }
      >
        <p>
          Adds a customer before they&apos;ve written to you, for example when they sign up on your site. When they later email you from that address, message you
          from that number, or sign in to your website&apos;s chat with that ID, it&apos;s the same customer. (Website visitors who only type an email into the
          chat get a profile of their own, since anyone can type any address; your team can merge the two.) Sends a{" "}
          <Link href="/docs/webhooks/events#contact_created">contact_created</Link> webhook.
        </p>
        <Params title="Body">
          <Param name="name" type="string" required>
            Up to 120 characters.
          </Param>
          <Param name="email" type="string">
            Refused if another customer already has it.
          </Param>
          <Param name="phone" type="string">
            Spaces and dashes are removed: <code>+254 712 345 678</code> is stored as <code>+254712345678</code>.
          </Param>
          <Param name="identifier" type="string">
            Your ID for them. Must not belong to another customer.
          </Param>
          <Param name="company" type="string" />
          <Param name="location" type="string" />
          <Param name="customAttributes" type="object">
            Your own fields, as text values.
          </Param>
        </Params>
        <Callout type="note">
          An email or ID that&apos;s already taken gets <code>400 validation_failed</code>, with the field named in <code>fields</code>. To create-or-update,
          look the customer up by <code>identifier</code> first, then create or update them.
        </Callout>
      </ApiEndpoint>

      <ApiEndpoint
        id="retrieve"
        title="Get a customer"
        method="GET"
        path="/v1/contacts/:id"
        permission="contacts:read"
        examples={
          <>
            <RequestExample request={{ method: "GET", path: `/contacts/${EXAMPLE_IDS.amina}` }} />
            <JsonExample value={exampleContactDetail} />
          </>
        }
      >
        <p>The customer, with everything their profile shows in RelayDesk.</p>
        <Params title="Returns">
          <Param name="contact" type="object">
            The customer object.
          </Param>
          <Param name="channels" type="array">
            Where they&apos;ve talked to you: <code>inboxId</code>, <code>inboxName</code>, <code>channel</code>, their <code>handle</code> there, and whether
            they were <code>verified</code>.
          </Param>
          <Param name="stats" type="object">
            <code>conversations</code> and <code>open</code> counts; their satisfaction ratings as <code>csatAverage</code> (1 to 5), <code>csatScore</code> (the
            percentage of 4 and 5 ratings) and <code>csatCount</code>; and <code>avgFirstResponse</code>, your average first reply time in seconds.
          </Param>
          <Param name="conversations" type="array">
            Their 25 most recent conversations, in short.
          </Param>
          <Param name="notes" type="array">
            Notes your team left on their profile.
          </Param>
          <Param name="possibleDuplicates" type="array">
            Up to 5 other customers with the same email or phone, who might be the same person.
          </Param>
        </Params>
      </ApiEndpoint>

      <ApiEndpoint
        id="update"
        title="Update a customer"
        method="PATCH"
        path="/v1/contacts/:id"
        permission="contacts:write"
        examples={
          <>
            <RequestExample request={{ method: "PATCH", path: `/contacts/${EXAMPLE_IDS.amina}`, body: { company: "Kahawa Roasters", customAttributes: { plan: "wholesale", accountManager: "Baraka" } } }} />
            <JsonExample value={exampleContact} />
          </>
        }
      >
        <p>
          Send only the fields you want to change. Returns the customer, and sends a <Link href="/docs/webhooks/events#contact_updated">contact_updated</Link>{" "}
          webhook.
        </p>
        <Params title="Body">
          <Param name="name" type="string" />
          <Param name="email" type="string | null">
            <code>null</code> or <code>&quot;&quot;</code> removes it.
          </Param>
          <Param name="phone" type="string | null">
            <code>null</code> removes it.
          </Param>
          <Param name="identifier" type="string | null">
            Must not belong to another customer. <code>null</code> removes it.
          </Param>
          <Param name="company" type="string" />
          <Param name="location" type="string" />
          <Param name="customAttributes" type="object">
            Replaces all of their custom fields, so send the ones you want to keep too. <code>{"{}"}</code> removes them all.
          </Param>
          <Param name="blocked" type="boolean" />
        </Params>
      </ApiEndpoint>

      <ApiEndpoint
        id="delete"
        title="Delete a customer"
        method="DELETE"
        path="/v1/contacts/:id"
        permission="contacts:write"
        examples={
          <>
            <RequestExample request={{ method: "DELETE", path: `/contacts/${EXAMPLE_IDS.amina}` }} />
            <JsonExample value={{ deleted: true }} />
          </>
        }
      >
        <p>
          Deletes the customer and every conversation and message with them, for example when someone asks you to erase their data. It can&apos;t be undone.
        </p>
      </ApiEndpoint>
    </DocsArticle>
  )
}
