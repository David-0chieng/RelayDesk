import { eq } from "drizzle-orm"

import { db, schema } from "@/lib/server/db"
import { canDisplayInline, readFileData, validFileSignature } from "@/lib/server/storage"

/**
 * Serves a stored file to anyone holding its signed link. Files that could run scripts
 * (HTML, SVG, …) are always downloaded, never displayed.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const url = new URL(request.url)
  if (!/^[0-9a-f-]{36}$/i.test(id) || !validFileSignature(id, url.searchParams.get("sig"))) {
    return new Response("Not found", { status: 404 })
  }
  const [file] = await db.select().from(schema.files).where(eq(schema.files.id, id)).limit(1)
  if (!file) return new Response("Not found", { status: 404 })
  const data = await readFileData(file)
  if (!data) return new Response("Not found", { status: 404 })

  const inline = canDisplayInline(file.contentType) && url.searchParams.get("download") !== "1"
  const encodedName = encodeURIComponent(file.fileName)
  return new Response(Buffer.isBuffer(data) ? new Uint8Array(data) : data, {
    headers: {
      "Content-Type": inline ? file.contentType : "application/octet-stream",
      "Content-Length": String(file.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodedName}`,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'self'",
    },
  })
}
