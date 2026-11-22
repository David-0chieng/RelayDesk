import "server-only"

import { hmacHex, safeEqual } from "../crypto"
import { META_GRAPH_URL, META_GRAPH_VERSION } from "../env"
import { publicFetch } from "../net"
import { DeliveryError } from "./dispatch"

/** Meta signs every webhook body with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function validMetaSignature(rawBody: string, header: string | null, appSecret: string | undefined) {
  if (!header || !appSecret) return false
  const expected = `sha256=${hmacHex(appSecret, rawBody)}`
  return safeEqual(header.trim().toLowerCase(), expected)
}

/** The GET handshake Meta sends when you save the webhook URL in the app dashboard. */
export function verificationChallenge(url: URL, verifyToken: string | undefined) {
  const mode = url.searchParams.get("hub.mode")
  const token = url.searchParams.get("hub.verify_token")
  const challenge = url.searchParams.get("hub.challenge")
  if (mode === "subscribe" && verifyToken && token && safeEqual(token, verifyToken) && challenge) return challenge
  return null
}

interface GraphErrorBody {
  error?: { message?: string; type?: string; code?: number; error_subcode?: number; error_user_title?: string; error_user_msg?: string; error_data?: { details?: string } }
}

/** Plain-language versions of the Graph errors agents actually run into. */
function explain(code: number | undefined, message: string) {
  switch (code) {
    case 131047:
      return "More than 24 hours have passed since the customer last wrote, so WhatsApp only accepts a template message."
    case 131026:
      return "WhatsApp couldn't deliver this message to the customer's number."
    case 131051:
      return "WhatsApp doesn't support this kind of message."
    case 190:
      return "The access token has expired or was revoked. Reconnect this inbox in Settings → Inboxes."
    case 10:
    case 200:
      return "The Meta app is missing a permission needed to send this message."
    case 551:
      return "This person isn't available to receive messages right now."
    default:
      return message
  }
}

export async function graph<T>(
  path: string,
  options: {
    token: string
    method?: "GET" | "POST" | "DELETE"
    body?: unknown
    form?: FormData
    base?: string
    query?: Record<string, string>
    authInQuery?: boolean
    /** For the few endpoints Meta documents without a version, like Instagram's refresh_access_token. */
    unversioned?: boolean
  }
): Promise<T> {
  const base = options.base ?? META_GRAPH_URL
  const url = new URL(`${base}/${options.unversioned ? "" : `${META_GRAPH_VERSION}/`}${path.replace(/^\/+/, "")}`)
  for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value)
  if (options.authInQuery) url.searchParams.set("access_token", options.token)
  const headers: Record<string, string> = options.authInQuery ? {} : { Authorization: `Bearer ${options.token}` }
  if (options.body !== undefined) headers["Content-Type"] = "application/json"

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? (options.body !== undefined || options.form ? "POST" : "GET"),
      headers,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      signal: AbortSignal.timeout(20_000),
    })
  } catch (error) {
    throw new DeliveryError(`Couldn't reach Meta: ${error instanceof Error ? error.message : String(error)}`)
  }
  const text = await response.text()
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {}
  if (!response.ok) {
    const error = (data as GraphErrorBody | null)?.error
    const message = error?.error_user_msg || error?.error_data?.details || error?.message || `Meta answered ${response.status}`
    throw new DeliveryError(explain(error?.code, message))
  }
  return data as T
}

/** Downloads media Meta hosts behind the access token. The link comes from Meta, but the token must only ever go to a public host. */
export async function downloadWithToken(url: string, token: string, maxBytes = 25 * 1024 * 1024) {
  const response = await publicFetch(url, { headers: { Authorization: `Bearer ${token}` }, timeoutMs: 30_000, maxBytes })
  if (!response.ok) throw new Error(`Media download failed with ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (data.length > maxBytes) throw new Error("Media is too large")
  return { data, contentType: response.headers.get("content-type") ?? "application/octet-stream" }
}

export const extensionFor = (contentType: string) =>
  ({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/3gpp": "3gp",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
    "audio/aac": "aac",
    "audio/amr": "amr",
    "audio/mp4": "m4a",
    "application/pdf": "pdf",
  })[contentType.split(";")[0].trim()] ?? "bin"
