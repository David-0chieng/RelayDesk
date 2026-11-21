import "server-only"

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto"

import { appSecret } from "./env"

/* ───────────── Passwords: scrypt, parameters stored with each hash ───────────── */

const SCRYPT = { N: 2 ** 16, r: 8, p: 1, keyLength: 64 }

function scrypt(password: string, salt: Buffer, keyLength: number, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) =>
    scryptCallback(password.normalize("NFKC"), salt, keyLength, options, (error, key) =>
      error ? reject(error) : resolve(key)
    )
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const { N, r, p, keyLength } = SCRYPT
  const key = await scrypt(password, salt, keyLength, { N, r, p, maxmem: 256 * N * r })
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join("$")
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, saltText, keyText] = stored.split("$")
  if (scheme !== "scrypt" || !saltText || !keyText) return false
  const expected = Buffer.from(keyText, "base64url")
  const N = Number(n)
  const options = { N, r: Number(r), p: Number(p), maxmem: 256 * N * Number(r) }
  const actual = await scrypt(password, Buffer.from(saltText, "base64url"), expected.length, options)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** A hash that takes as long to check as a real one, for unknown emails (no timing leak). */
export const DUMMY_PASSWORD_HASH =
  "scrypt$65536$8$1$AAAAAAAAAAAAAAAAAAAAAA$" + Buffer.alloc(64).toString("base64url")

/* ───────────────────────────── Tokens ───────────────────────────── */

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url")
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex")

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/* ─────────── Keys derived from APP_SECRET, one per purpose ─────────── */

const keyCache = new Map<string, Buffer>()
function derivedKey(purpose: string): Buffer {
  let key = keyCache.get(purpose)
  if (!key) {
    key = Buffer.from(hkdfSync("sha256", appSecret(), "relaydesk", purpose, 32))
    keyCache.set(purpose, key)
  }
  return key
}

/* ─────────── Secrets at rest (channel tokens, SMTP passwords): AES-256-GCM ─────────── */

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", derivedKey("secrets"), iv)
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()])
  return ["v1", iv.toString("base64url"), data.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".")
}

export function decryptJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback
  const [version, iv, data, tag] = text.split(".")
  if (version !== "v1" || !iv || !data || !tag) return fallback
  try {
    const decipher = createDecipheriv("aes-256-gcm", derivedKey("secrets"), Buffer.from(iv, "base64url"))
    decipher.setAuthTag(Buffer.from(tag, "base64url"))
    const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()])
    return JSON.parse(plain.toString("utf8")) as T
  } catch {
    return fallback
  }
}

/* ─────────── Signed values (widget visitor tokens, file links) ─────────── */

export function signValue(purpose: string, value: string): string {
  const mac = createHmac("sha256", derivedKey(`sign:${purpose}`)).update(value).digest("base64url")
  return `${Buffer.from(value).toString("base64url")}.${mac}`
}

export function readSignedValue(purpose: string, token: string | null | undefined): string | null {
  if (!token) return null
  const [encoded, mac] = token.split(".")
  if (!encoded || !mac) return null
  const value = Buffer.from(encoded, "base64url").toString("utf8")
  const expected = createHmac("sha256", derivedKey(`sign:${purpose}`)).update(value).digest("base64url")
  return safeEqual(mac, expected) ? value : null
}

/** HMAC-SHA256 hex digest, used to sign outgoing webhooks and verify Meta signatures. */
export const hmacHex = (secret: string | Buffer, body: string | Buffer) =>
  createHmac("sha256", secret).update(body).digest("hex")

/** Short, URL-safe MAC of a value (e.g. a file id), for links that can't be forged. */
export const macValue = (purpose: string, value: string) =>
  createHmac("sha256", derivedKey(`mac:${purpose}`)).update(value).digest("base64url").slice(0, 32)
