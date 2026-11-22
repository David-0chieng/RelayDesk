import "server-only"

import { del, get, put } from "@vercel/blob"
import { eq, inArray } from "drizzle-orm"

import { macValue, safeEqual } from "./crypto"
import { db, schema, type Tx } from "./db"
import { appUrl } from "./env"
import { publicFetch } from "./net"

/** Vercel functions reject request bodies over 4.5 MB, so uploads stay under that. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024

/** A private Vercel Blob store is used when one is connected; otherwise files live in Postgres. */
export const blobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)

/** Largest file we keep when it has to live in Postgres (it's served back through a function). */
const MAX_DB_BYTES = 4 * 1024 * 1024

export type StoredFile = typeof schema.files.$inferSelect

function safeFileName(name: string) {
  const cleaned = name.normalize("NFKC").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").trim()
  return (cleaned || "file").slice(-120)
}

export async function storeFile(
  input: {
    workspaceId: string
    data: Buffer
    fileName: string
    contentType: string
    kind?: "attachment" | "avatar" | "article"
    messageId?: string | null
    uploadedByUserId?: string | null
    uploadedByContactId?: string | null
  },
  tx: Tx = db
): Promise<StoredFile> {
  const fileName = safeFileName(input.fileName)
  const contentType = input.contentType || "application/octet-stream"
  const id = crypto.randomUUID()

  let storage: "db" | "blob" = "db"
  let storageKey: string | null = null
  if (blobConfigured()) {
    const result = await put(`workspaces/${input.workspaceId}/${input.kind ?? "attachment"}/${id}/${fileName}`, input.data, {
      access: "private",
      contentType,
      addRandomSuffix: false,
    })
    storage = "blob"
    storageKey = result.pathname
  } else if (input.data.length > MAX_DB_BYTES) {
    throw new Error(`File too large to store without Vercel Blob (${input.data.length} bytes)`)
  }

  const [file] = await tx
    .insert(schema.files)
    .values({
      id,
      workspaceId: input.workspaceId,
      messageId: input.messageId ?? null,
      kind: input.kind ?? "attachment",
      fileName,
      contentType,
      size: input.data.length,
      storage,
      storageKey,
      uploadedByUserId: input.uploadedByUserId ?? null,
      uploadedByContactId: input.uploadedByContactId ?? null,
    })
    .returning()
  if (storage === "db") await tx.insert(schema.fileBlobs).values({ fileId: id, data: input.data })
  return file
}

export async function readFileData(file: StoredFile): Promise<ReadableStream<Uint8Array> | Buffer | null> {
  if (file.storage === "blob" && file.storageKey) {
    const result = await get(file.storageKey, { access: "private" })
    return result && result.statusCode === 200 ? result.stream : null
  }
  const [row] = await db.select().from(schema.fileBlobs).where(eq(schema.fileBlobs.fileId, file.id)).limit(1)
  return row?.data ?? null
}

export async function readFileBuffer(file: StoredFile): Promise<Buffer | null> {
  const data = await readFileData(file)
  if (!data) return null
  if (Buffer.isBuffer(data)) return data
  return Buffer.from(await new Response(data).arrayBuffer())
}

/** Removes stored objects whose rows are already gone (e.g. a deleted workspace's uploads). Best effort. */
export async function deleteBlobs(keys: string[]) {
  if (!keys.length || !blobConfigured()) return
  for (let start = 0; start < keys.length; start += 100) {
    await del(keys.slice(start, start + 100)).catch((error) => console.error("[storage] blob delete failed:", error))
  }
}

export async function deleteFiles(ids: string[]) {
  if (!ids.length) return
  const rows = await db.select().from(schema.files).where(inArray(schema.files.id, ids))
  const blobKeys = rows.filter((row) => row.storage === "blob" && row.storageKey).map((row) => row.storageKey!)
  if (blobKeys.length) await del(blobKeys).catch((error) => console.error("[storage] blob delete failed:", error))
  await db.delete(schema.files).where(inArray(schema.files.id, ids))
}

/** Unforgeable link to a file. Relative by default; absolute for emails and Meta. */
export function fileUrl(fileId: string, options: { absolute?: boolean; download?: boolean } = {}) {
  const path = `/api/files/${fileId}?sig=${macValue("file", fileId)}${options.download ? "&download=1" : ""}`
  return options.absolute ? `${appUrl()}${path}` : path
}

export const validFileSignature = (fileId: string, signature: string | null) =>
  Boolean(signature) && safeEqual(signature!, macValue("file", fileId))

/** Types a browser may render inline without running scripts. Everything else downloads. */
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp|avif|bmp)|audio\/|video\/|application\/pdf$|text\/plain$)/
export const canDisplayInline = (contentType: string) => INLINE_TYPES.test(contentType)

/** Downloads a file from a link that arrived from outside (an attachment in a webhook), never from RelayDesk's own network. */
export async function fetchRemoteFile(url: string, init: { headers?: Record<string, string> } = {}, maxBytes = 25 * 1024 * 1024) {
  const response = await publicFetch(url, { headers: init.headers, timeoutMs: 20_000, maxBytes })
  if (!response.ok) throw new Error(`Download failed with ${response.status}`)
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length > maxBytes) throw new Error("File is too large")
  return { data: buffer, contentType: response.headers.get("content-type") ?? "application/octet-stream" }
}
