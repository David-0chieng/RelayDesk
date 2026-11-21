/** Reading customer lists exported from spreadsheets, CRMs and shops. Shared by the import preview and the server. */

export const MAX_IMPORT_ROWS = 10_000
/** Stays under the 4.5 MB request limit of serverless hosts. */
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024
export const MAX_CUSTOM_FIELDS = 30

type Field = "relaydesk_id" | "name" | "first_name" | "last_name" | "email" | "phone" | "company" | "location" | "city" | "country" | "identifier"

export type ColumnPlan = { index: number; header: string } & ({ kind: "field"; field: Field } | { kind: "custom"; key: string } | { kind: "ignored"; reason: string })

const ALIASES: Record<string, Field> = {
  relaydesk_id: "relaydesk_id",
  name: "name",
  full_name: "name",
  fullname: "name",
  contact_name: "name",
  customer_name: "name",
  customer: "name",
  display_name: "name",
  first_name: "first_name",
  firstname: "first_name",
  given_name: "first_name",
  last_name: "last_name",
  lastname: "last_name",
  surname: "last_name",
  family_name: "last_name",
  email: "email",
  email_address: "email",
  e_mail: "email",
  mail: "email",
  customer_email: "email",
  phone: "phone",
  phone_number: "phone",
  phone_no: "phone",
  mobile: "phone",
  mobile_number: "phone",
  mobile_phone: "phone",
  cell: "phone",
  telephone: "phone",
  tel: "phone",
  whatsapp: "phone",
  whatsapp_number: "phone",
  company: "company",
  company_name: "company",
  organization: "company",
  organisation: "company",
  business: "company",
  business_name: "company",
  location: "location",
  region: "location",
  city: "city",
  town: "city",
  country: "country",
  identifier: "identifier",
  id: "identifier",
  external_id: "identifier",
  customer_id: "identifier",
  user_id: "identifier",
  uid: "identifier",
}

/** Columns in RelayDesk's own export that describe activity, not the customer; re-importing an export skips them. */
const EXPORT_ONLY = new Set(["conversations", "open", "blocked", "last_activity_utc", "created_utc", "last_activity", "created_at", "updated_at"])

export const FIELD_NAMES: Record<Field, string> = {
  relaydesk_id: "RelayDesk ID (from an export)",
  name: "Name",
  first_name: "First name",
  last_name: "Last name",
  email: "Email",
  phone: "Phone",
  company: "Company",
  location: "Location",
  city: "City",
  country: "Country",
  identifier: "Customer ID",
}

const normalizeHeader = (header: string) =>
  header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

/** What each column of the file will become. */
export function planColumns(headers: string[]): ColumnPlan[] {
  const taken = new Set<string>()
  return headers.map((raw, index) => {
    const header = raw.trim()
    const key = normalizeHeader(header)
    if (!key) return { index, header, kind: "ignored", reason: "no column name" }
    const field = ALIASES[key]
    if (field) {
      if (taken.has(field)) return { index, header, kind: "ignored", reason: `another column is already the ${FIELD_NAMES[field].toLowerCase()}` }
      taken.add(field)
      return { index, header, kind: "field", field }
    }
    if (EXPORT_ONLY.has(key)) return { index, header, kind: "ignored", reason: "worked out by RelayDesk" }
    const customKey = header.slice(0, 40)
    if (taken.has(`custom:${customKey.toLowerCase()}`)) return { index, header, kind: "ignored", reason: "same name as another column" }
    taken.add(`custom:${customKey.toLowerCase()}`)
    return { index, header, kind: "custom", key: customKey }
  })
}

/** True when the file has something we can match or create customers by. */
export const hasIdentityColumn = (plan: ColumnPlan[]) =>
  plan.some((column) => column.kind === "field" && ["relaydesk_id", "name", "first_name", "email", "phone", "identifier"].includes(column.field))

export interface ImportedContact {
  /** Line in the file, counting the header as line 1. */
  row: number
  /** Set when the file came from a RelayDesk export, so rows match the same customers exactly. */
  relaydeskId: string | null
  name: string
  email: string | null
  phone: string | null
  company: string
  location: string
  identifier: string | null
  customAttributes: Record<string, string>
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Same clean-up as phone numbers typed into the app: digits and a leading +. */
export const normalizePhone = (raw: string) => raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "").slice(0, 20)

/** One line of the file as a customer, or the reason it can't be imported. */
export function readContactRow(cells: string[], plan: ColumnPlan[], row: number): { contact: ImportedContact; error?: undefined } | { contact?: undefined; error: string } {
  const fields: Partial<Record<Field, string>> = {}
  const customAttributes: Record<string, string> = {}
  for (const column of plan) {
    // Exports (ours included) put ' in front of values starting with = + - @ so spreadsheets don't run them.
    const value = (cells[column.index] ?? "").trim().replace(/^'(?=[=+\-@])/, "")
    if (!value) continue
    if (column.kind === "field") fields[column.field] = value
    else if (column.kind === "custom" && Object.keys(customAttributes).length < MAX_CUSTOM_FIELDS) customAttributes[column.key] = value.slice(0, 500)
  }

  const email = fields.email?.toLowerCase() ?? null
  if (email && (!EMAIL.test(email) || email.length > 200)) return { error: `“${fields.email}” isn't a valid email address.` }
  const phone = fields.phone ? normalizePhone(fields.phone) : null
  if (fields.phone && (phone ?? "").replace(/\D/g, "").length < 6) return { error: `“${fields.phone}” doesn't look like a phone number.` }
  const identifier = fields.identifier ?? null
  if (identifier && identifier.length > 120) return { error: "Customer IDs can be up to 120 characters." }
  const relaydeskId = fields.relaydesk_id?.toLowerCase() ?? null
  if (relaydeskId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(relaydeskId)) return { error: `“${fields.relaydesk_id}” isn't a RelayDesk ID.` }
  const name = (fields.name ?? [fields.first_name, fields.last_name].filter(Boolean).join(" ")).replace(/\s+/g, " ").slice(0, 120)
  if (!name && !email && !phone && !identifier && !relaydeskId) return { error: "Needs at least a name, email, phone number or customer ID." }

  return {
    contact: {
      row,
      relaydeskId,
      name,
      email,
      phone: phone || null,
      company: (fields.company ?? "").slice(0, 120),
      location: (fields.location ?? [fields.city, fields.country].filter(Boolean).join(", ")).slice(0, 120),
      identifier,
      customAttributes,
    },
  }
}

export const SAMPLE_IMPORT_CSV = [
  "name,email,phone_number,company,location,identifier,plan",
  "Amina Hassan,amina@example.com,+254 712 345 678,Kahawa Traders,\"Mombasa, Kenya\",CUS-1001,Wholesale",
  "Juma Mwangi,juma@example.com,,,Nairobi,CUS-1002,Retail",
].join("\r\n")
