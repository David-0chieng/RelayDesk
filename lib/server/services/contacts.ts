import "server-only"

import { and, asc, desc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm"

import { hasIdentityColumn, MAX_CUSTOM_FIELDS, MAX_IMPORT_ROWS, planColumns, readContactRow, type ImportedContact } from "@/lib/shared/contact-import"
import { parseCsv } from "@/lib/shared/csv"
import type { ContactDetailDTO, ContactListItemDTO, ContactNoteDTO, Page } from "@/lib/shared/dto"

import { badRequest, forbidden, notFound } from "../api"
import type { SessionContext } from "../auth/session"
import { db, schema, type Tx } from "../db"
import { publish, publishNow } from "../realtime/publish"
import { loadMembers } from "./context"
import { avatarUrl, contactDTO } from "./serialize"
import { contactHookPayload, emitWebhook } from "./webhooks"

type Viewer = Pick<SessionContext, "user" | "workspace" | "role">
type ContactRow = typeof schema.contacts.$inferSelect

export async function findContact(workspaceId: string, contactId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(contactId)) throw notFound("That customer")
  const [contact] = await db
    .select()
    .from(schema.contacts)
    .where(and(eq(schema.contacts.id, contactId), eq(schema.contacts.workspaceId, workspaceId)))
    .limit(1)
  if (!contact) throw notFound("That customer")
  return contact
}

/** Agents only see customers who have written to an inbox they're in (admins see everyone). */
async function assertCanSee(viewer: Viewer, visible: string[], contactId: string) {
  if (viewer.role === "admin") return
  const [row] = visible.length
    ? await db
        .select({ id: schema.conversations.id })
        .from(schema.conversations)
        .where(and(eq(schema.conversations.contactId, contactId), inArray(schema.conversations.inboxId, visible)))
        .limit(1)
    : []
  // Customers added by hand have no conversations yet; any agent may see those.
  const [any] = row ? [row] : await db.select({ id: schema.conversations.id }).from(schema.conversations).where(eq(schema.conversations.contactId, contactId)).limit(1)
  if (!row && any) throw forbidden("This customer only talks to inboxes you're not in.")
}

function visibleConversations(viewer: Viewer, visible: string[]): SQL | undefined {
  if (viewer.role === "admin") return undefined
  return visible.length ? inArray(schema.conversations.inboxId, visible) : sql`false`
}

type IdentityRow = { inboxId: string; channel: string; sourceId: string }

/** A WhatsApp business-scoped id ("KE.1349…") saved alongside the customer's number in the same inbox. */
const linkedWhatsAppId = (identity: IdentityRow, all: IdentityRow[]) =>
  identity.channel === "whatsapp" && !/^\d+$/.test(identity.sourceId) && all.some((other) => other !== identity && other.inboxId === identity.inboxId)

export async function contactDetail(viewer: Viewer, visible: string[], contactId: string): Promise<ContactDetailDTO> {
  const contact = await findContact(viewer.workspace.id, contactId)
  await assertCanSee(viewer, visible, contact.id)
  const conversationScope = and(eq(schema.conversations.contactId, contact.id), visibleConversations(viewer, visible))

  const [identities, conversations, [counts], [csat], [response], notes, duplicates] = await Promise.all([
    db
      .select({ inboxId: schema.inboxes.id, inboxName: schema.inboxes.name, channel: schema.inboxes.channel, sourceId: schema.contactIdentities.sourceId })
      .from(schema.contactIdentities)
      .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.contactIdentities.inboxId))
      .where(eq(schema.contactIdentities.contactId, contact.id)),
    db
      .select({ conversation: schema.conversations, channel: schema.inboxes.channel })
      .from(schema.conversations)
      .innerJoin(schema.inboxes, eq(schema.inboxes.id, schema.conversations.inboxId))
      .where(conversationScope)
      .orderBy(desc(schema.conversations.lastMessageAt))
      .limit(25),
    db
      .select({
        total: sql<number>`count(*)::int`,
        open: sql<number>`count(*) filter (where ${schema.conversations.status} <> 'resolved')::int`,
      })
      .from(schema.conversations)
      .where(conversationScope),
    db
      .select({
        average: sql<number | null>`avg(${schema.csatResponses.rating})::float`,
        positive: sql<number>`count(*) filter (where ${schema.csatResponses.rating} >= 4)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.csatResponses)
      .where(and(eq(schema.csatResponses.contactId, contact.id), eq(schema.csatResponses.workspaceId, viewer.workspace.id))),
    db
      .select({ average: sql<number | null>`avg(${schema.reportEvents.value})::float` })
      .from(schema.reportEvents)
      .innerJoin(schema.conversations, eq(schema.conversations.id, schema.reportEvents.conversationId))
      .where(and(eq(schema.conversations.contactId, contact.id), eq(schema.reportEvents.name, "first_response"))),
    listNotes(viewer.workspace.id, contact.id),
    contact.email || contact.phone
      ? db
          .select({ id: schema.contacts.id, name: schema.contacts.name, email: schema.contacts.email, phone: schema.contacts.phone })
          .from(schema.contacts)
          .where(
            and(
              eq(schema.contacts.workspaceId, viewer.workspace.id),
              ne(schema.contacts.id, contact.id),
              or(
                contact.email ? sql`lower(${schema.contacts.email}) = ${contact.email.toLowerCase()}` : undefined,
                contact.phone ? eq(schema.contacts.phone, contact.phone) : undefined
              )
            )
          )
          .limit(5)
      : Promise.resolve([]),
  ])

  return {
    contact: contactDTO(contact),
    channels: identities.filter((identity) => !linkedWhatsAppId(identity, identities)).map((identity) => ({
      inboxId: identity.inboxId,
      inboxName: identity.inboxName,
      channel: identity.channel,
      // Widget visitor ids and Meta's scoped ids mean nothing to people; emails and phone numbers do.
      handle: identity.channel === "email" || (identity.channel === "whatsapp" && /^\d+$/.test(identity.sourceId)) ? identity.sourceId : null,
      // Signed-in website visitors whose site vouched for them are keyed "user:<their id>".
      verified: identity.channel === "widget" && identity.sourceId.startsWith("user:"),
    })),
    stats: {
      conversations: counts.total,
      open: counts.open,
      csatAverage: csat.count ? Math.round(csat.average! * 10) / 10 : null,
      csatScore: csat.count ? Math.round((csat.positive / csat.count) * 100) : null,
      csatCount: csat.count,
      avgFirstResponse: response.average === null ? null : Math.round(response.average),
    },
    conversations: conversations.map(({ conversation, channel }) => ({
      id: conversation.id,
      number: conversation.number,
      status: conversation.status,
      inboxId: conversation.inboxId,
      channel,
      subject: conversation.subject,
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      lastMessagePreview: conversation.lastMessagePreview,
      assigneeId: conversation.assigneeId,
    })),
    notes,
    possibleDuplicates: duplicates.map((row) => ({ ...row, name: row.name || row.email || row.phone || "Visitor" })),
  }
}

export interface ContactPatch {
  name?: string
  email?: string | null
  phone?: string | null
  identifier?: string | null
  company?: string
  location?: string
  customAttributes?: Record<string, string>
  blocked?: boolean
}

/** Custom fields as stored: trimmed string values, up to 30 of them. */
function cleanCustomAttributes(attributes: Record<string, string>) {
  const entries = Object.entries(attributes)
    .map(([key, value]) => [key.trim().slice(0, 40), String(value).trim().slice(0, 500)] as const)
    .filter(([key]) => key)
  if (entries.length > 30) throw badRequest("A customer can have up to 30 custom fields.")
  return Object.fromEntries(entries)
}

export async function updateContact(viewer: Viewer, visible: string[], contactId: string, patch: ContactPatch) {
  const contact = await findContact(viewer.workspace.id, contactId)
  await assertCanSee(viewer, visible, contact.id)
  const changes: Partial<ContactRow> = {}
  if (patch.name !== undefined) changes.name = patch.name.trim().slice(0, 120)
  // Unlike creating, an address another customer has is allowed: the profiles then offer to merge.
  if (patch.email !== undefined) changes.email = patch.email ? patch.email.trim().toLowerCase() : null
  if (patch.phone !== undefined) changes.phone = patch.phone ? patch.phone.replace(/[^\d+]/g, "").slice(0, 20) || null : null
  if (patch.identifier !== undefined) {
    changes.identifier = patch.identifier?.trim().slice(0, 120) || null
    if (changes.identifier && changes.identifier !== contact.identifier) await assertIdentifierFree(viewer.workspace.id, changes.identifier)
  }
  if (patch.company !== undefined) changes.company = patch.company.trim().slice(0, 120)
  if (patch.location !== undefined) changes.location = patch.location.trim().slice(0, 120)
  if (patch.customAttributes !== undefined) changes.customAttributes = cleanCustomAttributes(patch.customAttributes)
  if (patch.blocked !== undefined) changes.blocked = patch.blocked
  if (!Object.keys(changes).length) return contactDTO(contact)

  const [updated] = await db.update(schema.contacts).set(changes).where(eq(schema.contacts.id, contact.id)).returning()
  await publishNow(viewer.workspace.id, [{ audience: "agents", type: "contact.updated", payload: contactDTO(updated) as unknown as Record<string, unknown> }])
  emitWebhook(viewer.workspace.id, "contact_updated", { ...contactHookPayload(updated), changed: Object.keys(changes) })
  return contactDTO(updated)
}

async function assertIdentifierFree(workspaceId: string, identifier: string) {
  const [taken] = await db
    .select({ id: schema.contacts.id })
    .from(schema.contacts)
    .where(and(eq(schema.contacts.workspaceId, workspaceId), eq(schema.contacts.identifier, identifier)))
    .limit(1)
  if (taken) throw badRequest("Another customer already has this ID.", { identifier: "Already used by another customer." })
}

export async function createContact(
  workspaceId: string,
  input: {
    name: string
    email?: string | null
    phone?: string | null
    identifier?: string | null
    company?: string
    location?: string
    customAttributes?: Record<string, string>
  }
) {
  const customAttributes = input.customAttributes ? cleanCustomAttributes(input.customAttributes) : undefined
  const identifier = input.identifier?.trim().slice(0, 120) || null
  if (identifier) await assertIdentifierFree(workspaceId, identifier)
  const email = input.email?.trim().toLowerCase() || null
  if (email) {
    const [taken] = await db
      .select({ id: schema.contacts.id })
      .from(schema.contacts)
      .where(and(eq(schema.contacts.workspaceId, workspaceId), sql`lower(${schema.contacts.email}) = ${email}`))
      .limit(1)
    if (taken) throw badRequest("A customer with this email already exists.", { email: "Already used by another customer." })
  }
  const [contact] = await db
    .insert(schema.contacts)
    .values({
      workspaceId,
      name: input.name.trim().slice(0, 120),
      email,
      phone: input.phone?.replace(/[^\d+]/g, "").slice(0, 20) || null,
      identifier,
      company: input.company?.trim().slice(0, 120) ?? "",
      location: input.location?.trim().slice(0, 120) ?? "",
      ...(customAttributes ? { customAttributes } : {}),
    })
    .returning()
  emitWebhook(workspaceId, "contact_created", contactHookPayload(contact))
  return contactDTO(contact)
}

/* ───────────── CSV import ───────────── */

export interface ImportResult {
  /** Customer rows in the file. */
  total: number
  created: number
  updated: number
  /** Matched an existing customer but had nothing new. */
  unchanged: number
  skipped: number
  /** The first 100 rows that couldn't be imported, and why. */
  errors: { row: number; error: string }[]
}

interface ImportDraft {
  existing: ContactRow | null
  name: string
  email: string | null
  phone: string | null
  company: string
  location: string
  identifier: string | null
  customAttributes: Record<string, string>
}

const isUniqueViolation = (error: unknown) =>
  typeof error === "object" && error !== null && ("code" in error ? error.code === "23505" : "cause" in error && (error.cause as { code?: string })?.code === "23505")

/**
 * Adds or updates customers from a CSV file. Rows match an existing customer by ID, then email,
 * then phone; values in the file replace what's stored, blanks leave it alone. All or nothing.
 * Imports don't send contact webhooks (a big file would flood them).
 */
export async function importContacts(workspaceId: string, text: string): Promise<ImportResult> {
  const table = parseCsv(text)
  if (!table.length) throw badRequest("That file is empty.")
  const [headers, ...lines] = table
  const plan = planColumns(headers)
  if (!hasIdentityColumn(plan)) throw badRequest("We couldn't find a name, email, phone or ID column. The first row of the file should have the column names.")
  if (!lines.length) throw badRequest("The file only has column names, no customers.")
  if (lines.length > MAX_IMPORT_ROWS) throw badRequest(`Import up to ${MAX_IMPORT_ROWS.toLocaleString("en")} customers at a time. Split the file and try again.`)

  const errors: ImportResult["errors"] = []
  const rows: ImportedContact[] = []
  lines.forEach((cells, index) => {
    const result = readContactRow(cells, plan, index + 2)
    if (result.contact) rows.push(result.contact)
    else errors.push({ row: index + 2, error: result.error })
  })
  const distinct = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => Boolean(value)))]
  const relaydeskIds = distinct(rows.map((row) => row.relaydeskId))
  const identifiers = distinct(rows.map((row) => row.identifier))
  const emails = distinct(rows.map((row) => row.email))
  const phones = distinct(rows.map((row) => row.phone))

  try {
    return await db.transaction(async (tx) => {
      const matchers: SQL[] = []
      if (relaydeskIds.length) matchers.push(inArray(schema.contacts.id, relaydeskIds))
      if (identifiers.length) matchers.push(inArray(schema.contacts.identifier, identifiers))
      if (emails.length) matchers.push(sql`lower(${schema.contacts.email}) in ${emails}`)
      if (phones.length) matchers.push(inArray(schema.contacts.phone, phones))
      const existing = matchers.length
        ? await tx
            .select()
            .from(schema.contacts)
            .where(and(eq(schema.contacts.workspaceId, workspaceId), or(...matchers)))
            // When two customers share a phone or email, the one who wrote most recently wins.
            .orderBy(sql`${schema.contacts.lastActivityAt} desc nulls last`, desc(schema.contacts.createdAt))
        : []

      const byId = new Map<string, ImportDraft>()
      const byIdentifier = new Map<string, ImportDraft>()
      const byEmail = new Map<string, ImportDraft>()
      const byPhone = new Map<string, ImportDraft>()
      const remember = (draft: ImportDraft) => {
        if (draft.existing) byId.set(draft.existing.id, draft)
        if (draft.identifier && !byIdentifier.has(draft.identifier)) byIdentifier.set(draft.identifier, draft)
        if (draft.email && !byEmail.has(draft.email)) byEmail.set(draft.email, draft)
        if (draft.phone && !byPhone.has(draft.phone)) byPhone.set(draft.phone, draft)
      }
      for (const row of existing) {
        remember({
          existing: row,
          name: row.name,
          email: row.email?.toLowerCase() ?? null,
          phone: row.phone,
          company: row.company,
          location: row.location,
          identifier: row.identifier,
          customAttributes: { ...row.customAttributes },
        })
      }

      const created: ImportDraft[] = []
      const touched = new Set<ImportDraft>()
      for (const row of rows) {
        // An id from our own export wins; one from another workspace simply doesn't match.
        let draft = row.relaydeskId ? byId.get(row.relaydeskId) : undefined
        if (!draft && row.identifier) draft = byIdentifier.get(row.identifier)
        if (!draft && row.email) {
          draft = byEmail.get(row.email)
          if (draft && row.identifier && draft.identifier) {
            errors.push({ row: row.row, error: `${row.email} belongs to the customer with ID “${draft.identifier}”, not “${row.identifier}”.` })
            continue
          }
        }
        if (!draft && row.phone) {
          const candidate = byPhone.get(row.phone)
          // Families and shops share phone numbers, so a phone only matches when nothing says it's
          // someone else: a different ID or a different email means a different person. (This also
          // means a phone match never replaces an email we already have.)
          const someoneElse = candidate && ((row.identifier && candidate.identifier) || (row.email && candidate.email && row.email !== candidate.email))
          if (candidate && !someoneElse) draft = candidate
        }
        if (!draft) {
          const fresh: ImportDraft = {
            existing: null,
            name: row.name,
            email: row.email,
            phone: row.phone,
            company: row.company,
            location: row.location,
            identifier: row.identifier,
            customAttributes: row.customAttributes,
          }
          created.push(fresh)
          remember(fresh)
          continue
        }
        const emailOwner = row.email ? byEmail.get(row.email) : undefined
        if (emailOwner && emailOwner !== draft) {
          errors.push({ row: row.row, error: `${row.email} is already used by another customer.` })
          continue
        }
        const identifierOwner = row.identifier ? byIdentifier.get(row.identifier) : undefined
        if (identifierOwner && identifierOwner !== draft) {
          errors.push({ row: row.row, error: `Customer ID “${row.identifier}” already belongs to another customer.` })
          continue
        }
        if (row.name) draft.name = row.name
        if (row.email) draft.email = row.email
        if (row.phone) draft.phone = row.phone
        if (row.company) draft.company = row.company
        if (row.location) draft.location = row.location
        if (row.identifier) draft.identifier = row.identifier
        draft.customAttributes = Object.fromEntries(Object.entries({ ...draft.customAttributes, ...row.customAttributes }).slice(0, MAX_CUSTOM_FIELDS))
        remember(draft)
        if (draft.existing) touched.add(draft)
      }

      const changed = (draft: ImportDraft) => {
        const row = draft.existing!
        return (
          row.name !== draft.name ||
          (row.email?.toLowerCase() ?? null) !== draft.email ||
          row.phone !== draft.phone ||
          row.company !== draft.company ||
          row.location !== draft.location ||
          row.identifier !== draft.identifier ||
          JSON.stringify(row.customAttributes) !== JSON.stringify(draft.customAttributes)
        )
      }
      const updates = [...touched].filter(changed)

      for (let start = 0; start < created.length; start += 500) {
        await tx.insert(schema.contacts).values(
          created.slice(start, start + 500).map((draft) => ({
            workspaceId,
            name: draft.name,
            email: draft.email,
            phone: draft.phone,
            company: draft.company,
            location: draft.location,
            identifier: draft.identifier,
            customAttributes: draft.customAttributes,
          }))
        )
      }
      for (let start = 0; start < updates.length; start += 500) {
        const values = sql.join(
          updates
            .slice(start, start + 500)
            .map(
              (draft) =>
                sql`(${draft.existing!.id}::uuid, ${draft.name}::text, ${draft.email}::text, ${draft.phone}::text, ${draft.company}::text, ${draft.location}::text, ${draft.identifier}::text, ${JSON.stringify(draft.customAttributes)}::jsonb)`
            ),
          sql`, `
        )
        await tx.execute(sql`
          update contacts as c
          set name = v.name, email = v.email, phone = v.phone, company = v.company, location = v.location,
              identifier = v.identifier, custom_attributes = v.custom_attributes, updated_at = now()
          from (values ${values}) as v(id, name, email, phone, company, location, identifier, custom_attributes)
          where c.id = v.id and c.workspace_id = ${workspaceId}
        `)
      }

      errors.sort((a, b) => a.row - b.row)
      return {
        total: lines.length,
        created: created.length,
        updated: updates.length,
        unchanged: touched.size - updates.length,
        skipped: errors.length,
        errors: errors.slice(0, 100),
      }
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw badRequest("Some of these customers changed while the file was importing. Try again.")
    throw error
  }
}

export async function deleteContact(workspaceId: string, contactId: string) {
  const contact = await findContact(workspaceId, contactId)
  await db.delete(schema.contacts).where(eq(schema.contacts.id, contact.id))
  await publishNow(workspaceId, [{ audience: "agents", type: "contact.deleted", payload: { id: contact.id } }])
}

/**
 * Folds a duplicate into the primary contact: channels, conversations, notes and ratings move
 * over, blanks on the primary are filled from the duplicate, then the duplicate is deleted.
 */
export async function mergeContacts(workspaceId: string, primaryId: string, duplicateId: string) {
  if (primaryId === duplicateId) throw badRequest("Pick two different customers to merge.")
  const primary = await findContact(workspaceId, primaryId)
  const duplicate = await findContact(workspaceId, duplicateId)
  const merged = await db.transaction((tx) => foldContact(tx, workspaceId, primary, duplicate))
  emitWebhook(workspaceId, "contact_updated", { ...contactHookPayload(merged), changed: ["merged"], mergedContactId: duplicate.id })
  return contactDTO(merged)
}

/** The inside of a merge, for callers that already hold a transaction. Returns the merged primary. */
export async function foldContact(tx: Tx, workspaceId: string, primary: ContactRow, duplicate: ContactRow) {
  // Folding a contact into itself would end by deleting it, with every conversation.
  if (primary.id === duplicate.id) throw new Error("Can't merge a customer into themselves")
  const fill: Partial<ContactRow> = {}
  if (!primary.name && duplicate.name) fill.name = duplicate.name
  if (!primary.email && duplicate.email) fill.email = duplicate.email
  if (!primary.phone && duplicate.phone) fill.phone = duplicate.phone
  if (!primary.company && duplicate.company) fill.company = duplicate.company
  if (!primary.location && duplicate.location) fill.location = duplicate.location
  if (!primary.avatarUrl && duplicate.avatarUrl) fill.avatarUrl = duplicate.avatarUrl
  if (!primary.identifier && duplicate.identifier) {
    // The id is unique, so it comes off the duplicate first.
    await tx.update(schema.contacts).set({ identifier: null }).where(eq(schema.contacts.id, duplicate.id))
    fill.identifier = duplicate.identifier
  }
  fill.customAttributes = { ...duplicate.customAttributes, ...primary.customAttributes }
  fill.blocked = primary.blocked || duplicate.blocked
  if (duplicate.lastActivityAt && (!primary.lastActivityAt || duplicate.lastActivityAt > primary.lastActivityAt)) {
    fill.lastActivityAt = duplicate.lastActivityAt
  }

  await tx.update(schema.contactIdentities).set({ contactId: primary.id }).where(eq(schema.contactIdentities.contactId, duplicate.id))
  await tx.update(schema.conversations).set({ contactId: primary.id }).where(eq(schema.conversations.contactId, duplicate.id))
  await tx
    .update(schema.messages)
    .set({ senderId: primary.id })
    .where(and(eq(schema.messages.senderType, "contact"), eq(schema.messages.senderId, duplicate.id)))
  await tx.update(schema.contactNotes).set({ contactId: primary.id }).where(eq(schema.contactNotes.contactId, duplicate.id))
  await tx.update(schema.csatResponses).set({ contactId: primary.id }).where(eq(schema.csatResponses.contactId, duplicate.id))
  await tx.update(schema.files).set({ uploadedByContactId: primary.id }).where(eq(schema.files.uploadedByContactId, duplicate.id))
  const [merged] = await tx.update(schema.contacts).set(fill).where(eq(schema.contacts.id, primary.id)).returning()
  await tx.delete(schema.contacts).where(eq(schema.contacts.id, duplicate.id))
  await publish(tx, workspaceId, [
    { audience: "agents", type: "contact.merged", payload: { from: duplicate.id, into: primary.id } },
    { audience: "agents", type: "contact.updated", payload: contactDTO(merged) as unknown as Record<string, unknown> },
  ])
  return merged
}

/* ───────────── Notes ───────────── */

export async function listNotes(workspaceId: string, contactId: string): Promise<ContactNoteDTO[]> {
  const rows = await db
    .select({ note: schema.contactNotes, author: { id: schema.users.id, name: schema.users.name, avatarFileId: schema.users.avatarFileId } })
    .from(schema.contactNotes)
    .leftJoin(schema.users, eq(schema.users.id, schema.contactNotes.authorId))
    .where(and(eq(schema.contactNotes.contactId, contactId), eq(schema.contactNotes.workspaceId, workspaceId)))
    .orderBy(desc(schema.contactNotes.createdAt))
    .limit(100)
  return rows.map(({ note, author }) => ({
    id: note.id,
    body: note.body,
    author: author ? { id: author.id, name: author.name, avatarUrl: avatarUrl(author.avatarFileId) } : null,
    createdAt: note.createdAt.toISOString(),
  }))
}

export async function addNote(viewer: Viewer, visible: string[], contactId: string, body: string): Promise<ContactNoteDTO> {
  const contact = await findContact(viewer.workspace.id, contactId)
  await assertCanSee(viewer, visible, contact.id)
  const text = body.trim()
  if (!text) throw badRequest("Write the note first.")
  const [note] = await db
    .insert(schema.contactNotes)
    .values({ workspaceId: viewer.workspace.id, contactId: contact.id, authorId: viewer.user.id, body: text.slice(0, 5000) })
    .returning()
  const members = await loadMembers(viewer.workspace.id)
  const author = members.find((member) => member.id === viewer.user.id)
  const dto: ContactNoteDTO = {
    id: note.id,
    body: note.body,
    author: author ? { id: author.id, name: author.name, avatarUrl: avatarUrl(author.avatarFileId) } : null,
    createdAt: note.createdAt.toISOString(),
  }
  await publishNow(viewer.workspace.id, [{ audience: "agents", type: "contact.note", payload: { contactId: contact.id, note: dto } }])
  return dto
}

export async function deleteNote(viewer: Viewer, contactId: string, noteId: string) {
  const [note] = await db
    .select()
    .from(schema.contactNotes)
    .where(and(eq(schema.contactNotes.id, noteId), eq(schema.contactNotes.contactId, contactId), eq(schema.contactNotes.workspaceId, viewer.workspace.id)))
  if (!note) throw notFound("That note")
  if (note.authorId !== viewer.user.id && viewer.role !== "admin") throw forbidden("You can only delete your own notes.")
  await db.delete(schema.contactNotes).where(eq(schema.contactNotes.id, note.id))
  await publishNow(viewer.workspace.id, [{ audience: "agents", type: "contact.note.deleted", payload: { contactId, noteId } }])
}

/* ───────────── Lists ───────────── */

export type ContactSort = "recent" | "name" | "newest"

export async function listContacts(
  viewer: Viewer,
  visible: string[],
  options: {
    q?: string | null
    sort: ContactSort
    page: number
    pageSize: number
    blocked?: boolean
    waiting?: boolean
    /** Exact matches, for looking a customer up by your own ID or their email. */
    identifier?: string | null
    email?: string | null
  }
): Promise<Page<ContactListItemDTO>> {
  const conditions: SQL[] = [eq(schema.contacts.workspaceId, viewer.workspace.id)]
  if (viewer.role !== "admin") {
    // Customers in the agent's inboxes, plus ones added by hand (no conversations yet).
    conditions.push(
      sql`(exists (select 1 from conversations cv where cv.contact_id = "contacts"."id" and cv.inbox_id in ${visible.length ? visible : [null]})
        or not exists (select 1 from conversations cv where cv.contact_id = "contacts"."id"))`
    )
  }
  if (options.blocked !== undefined) conditions.push(eq(schema.contacts.blocked, options.blocked))
  // "Waiting on us": an open conversation where the customer spoke last.
  if (options.waiting) {
    conditions.push(
      sql`exists (select 1 from conversations cv where cv.contact_id = "contacts"."id" and cv.status = 'open' and cv.waiting_since is not null)`
    )
  }
  if (options.identifier) conditions.push(eq(schema.contacts.identifier, options.identifier))
  if (options.email) conditions.push(sql`lower(${schema.contacts.email}) = ${options.email.toLowerCase()}`)
  const q = options.q?.trim().slice(0, 200)
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (character) => `\\${character}`)}%`
    conditions.push(
      sql`(${schema.contacts.name} ilike ${like} or ${schema.contacts.email} ilike ${like} or ${schema.contacts.phone} ilike ${like} or ${schema.contacts.company} ilike ${like})`
    )
  }
  const where = and(...conditions)
  // The id breaks ties (unnamed visitors all sort as ""), so pages never overlap or skip anyone.
  const order = [
    ...(options.sort === "name"
      ? [asc(sql`lower(${schema.contacts.name})`)]
      : options.sort === "newest"
        ? [desc(schema.contacts.createdAt)]
        : [sql`${schema.contacts.lastActivityAt} desc nulls last`, desc(schema.contacts.createdAt)]),
    asc(schema.contacts.id),
  ]

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        contact: schema.contacts,
        conversationCount: sql<number>`(select count(*)::int from conversations cv where cv.contact_id = "contacts"."id")`,
        openCount: sql<number>`(select count(*)::int from conversations cv where cv.contact_id = "contacts"."id" and cv.status <> 'resolved')`,
      })
      .from(schema.contacts)
      .where(where)
      .orderBy(...order)
      .limit(options.pageSize)
      .offset((options.page - 1) * options.pageSize),
    db.select({ total: sql<number>`count(*)::int` }).from(schema.contacts).where(where),
  ])
  return {
    items: rows.map((row) => ({ ...contactDTO(row.contact), conversationCount: row.conversationCount, openCount: row.openCount })),
    total,
    page: options.page,
    pageSize: options.pageSize,
  }
}

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value)
  // Leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** All customers the viewer can see, as CSV. */
export async function exportContactsCsv(viewer: Viewer, visible: string[]) {
  const contacts: ContactListItemDTO[] = []
  for (let page = 1; page <= 200; page++) {
    const batch = await listContacts(viewer, visible, { sort: "name", page, pageSize: 500 })
    contacts.push(...batch.items)
    if (batch.items.length < 500) break
  }
  // Custom fields get a column each, so the file can be edited and imported back.
  const custom = [...new Set(contacts.flatMap((contact) => Object.keys(contact.customAttributes)))].sort((a, b) => a.localeCompare(b))
  const lines = [["RelayDesk ID", "Name", "Email", "Phone", "Company", "Location", "Identifier", ...custom, "Conversations", "Open", "Blocked", "Last activity (UTC)", "Created (UTC)"].map(csvCell).join(",")]
  for (const contact of contacts) {
    lines.push(
      [
        contact.id,
        // Unnamed customers are listed by their email or as "Visitor"; keep the file's name blank for them.
        contact.name === (contact.email || contact.phone || "Visitor") ? "" : contact.name,
        contact.email,
        contact.phone,
        contact.company,
        contact.location,
        contact.identifier,
        ...custom.map((key) => contact.customAttributes[key] ?? ""),
        contact.conversationCount,
        contact.openCount,
        contact.blocked ? "yes" : "no",
        contact.lastActivityAt,
        contact.createdAt,
      ]
        .map(csvCell)
        .join(",")
    )
  }
  return lines.join("\r\n") + "\r\n"
}
