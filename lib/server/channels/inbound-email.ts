import "server-only"

/** Reads the raw RFC 822 message out of an inbound-email webhook request, as bytes. */

const RAW_FIELDS = ["email", "body-mime", "raw"]

/**
 * The message has to reach the MIME parser as bytes: decoding it as UTF-8 first would mangle
 * 8-bit parts written in other character sets (ISO-8859-1, Windows-1252, Shift_JIS …).
 */
export async function rawEmailFromRequest(request: Request): Promise<{ raw: Buffer } | { error: string; status: number }> {
  const type = request.headers.get("content-type") ?? ""

  if (type.includes("application/json")) {
    // Postmark sends the raw message as a JSON string, already decoded.
    const body = (await request.json().catch(() => null)) as { RawEmail?: unknown } | null
    if (typeof body?.RawEmail !== "string" || !body.RawEmail) {
      return { status: 422, error: "Turn on “Include raw email content in JSON payload” in Postmark, or post the raw message." }
    }
    return { raw: Buffer.from(body.RawEmail, "utf8") }
  }

  const bytes = Buffer.from(await request.arrayBuffer())
  if (type.includes("multipart/form-data")) {
    const boundary = type.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i)
    const field = boundary ? multipartField(bytes, boundary[1] ?? boundary[2], RAW_FIELDS) : null
    return field ? { raw: field } : { status: 422, error: "Post the raw message in an `email` or `body-mime` field." }
  }
  if (type.includes("application/x-www-form-urlencoded")) {
    const field = urlencodedField(bytes, RAW_FIELDS)
    return field ? { raw: field } : { status: 422, error: "Post the raw message in an `email` or `body-mime` field." }
  }
  return { raw: bytes }
}

/** The bytes of the first form-data part with one of these names. */
function multipartField(body: Buffer, boundary: string, names: string[]): Buffer | null {
  const first = Buffer.from(`--${boundary}`)
  const separator = Buffer.from(`\r\n--${boundary}`)
  let cursor = body.indexOf(first)
  if (cursor === -1) return null
  cursor += first.length
  while (cursor < body.length) {
    // "--" after a boundary closes the form.
    if (body[cursor] === 0x2d && body[cursor + 1] === 0x2d) return null
    const lineEnd = body.indexOf("\r\n", cursor)
    if (lineEnd === -1) return null
    const partStart = lineEnd + 2
    const partEnd = body.indexOf(separator, partStart)
    if (partEnd === -1) return null
    const part = body.subarray(partStart, partEnd)
    const headerEnd = part.indexOf("\r\n\r\n")
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString("latin1")
      const name = headers.match(/content-disposition:[^\r\n]*?\bname="([^"]*)"/i)?.[1]
      if (name && names.includes(name)) return part.subarray(headerEnd + 4)
    }
    cursor = partEnd + separator.length
  }
  return null
}

/** The percent-decoded bytes of the first urlencoded field with one of these names. */
function urlencodedField(body: Buffer, names: string[]): Buffer | null {
  for (const pair of body.toString("latin1").split("&")) {
    const equals = pair.indexOf("=")
    const name = percentDecode(equals === -1 ? pair : pair.slice(0, equals)).toString("utf8")
    if (names.includes(name)) return percentDecode(equals === -1 ? "" : pair.slice(equals + 1))
  }
  return null
}

/** `text` holds one byte per character (latin1), so unescaped bytes pass through unchanged. */
function percentDecode(text: string): Buffer {
  const out = Buffer.allocUnsafe(text.length)
  let length = 0
  for (let index = 0; index < text.length; index++) {
    const char = text.charCodeAt(index)
    if (char === 0x2b) {
      out[length++] = 0x20
    } else if (char === 0x25 && /^[0-9a-f]{2}$/i.test(text.slice(index + 1, index + 3))) {
      out[length++] = parseInt(text.slice(index + 1, index + 3), 16)
      index += 2
    } else {
      out[length++] = char & 0xff
    }
  }
  return out.subarray(0, length)
}
