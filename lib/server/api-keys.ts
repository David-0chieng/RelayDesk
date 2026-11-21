import "server-only"

import { randomInt } from "node:crypto"

/**
 * API key format: "rdk_" + 30 random base62 characters + a 6-character base62 CRC-32 checksum of
 * those 30 (GitHub's token design). The prefix makes leaked keys easy to recognise, and the
 * checksum lets anyone (us, secret scanners) reject a mistyped or made-up key without a lookup.
 * Keys made before this format ("rdk_" + 40 base64url characters) carry no checksum.
 */
export const API_KEY_PREFIX = "rdk_"
const RANDOM_LENGTH = 30
const CHECKSUM_LENGTH = 6
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
export const API_KEY_PATTERN = /^rdk_[0-9A-Za-z]{36}$/

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value >>> 0
})

/** CRC-32 (IEEE 802.3), the same as zlib's. */
export function crc32(text: string) {
  let crc = 0xffffffff
  for (const byte of Buffer.from(text, "utf8")) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function base62(value: number, width: number) {
  let out = ""
  let rest = value
  do {
    out = BASE62[rest % 62] + out
    rest = Math.floor(rest / 62)
  } while (rest > 0)
  return out.padStart(width, "0")
}

const checksum = (random: string) => base62(crc32(random), CHECKSUM_LENGTH)

export function generateApiKey() {
  let random = ""
  for (let index = 0; index < RANDOM_LENGTH; index++) random += BASE62[randomInt(BASE62.length)]
  return `${API_KEY_PREFIX}${random}${checksum(random)}`
}

/** False for a current-format key whose checksum doesn't match; true otherwise (including older keys). */
export function plausibleApiKey(token: string) {
  if (!token.startsWith(API_KEY_PREFIX)) return false
  const body = token.slice(API_KEY_PREFIX.length)
  if (body.length === RANDOM_LENGTH + CHECKSUM_LENGTH) {
    return API_KEY_PATTERN.test(token) && checksum(body.slice(0, RANDOM_LENGTH)) === body.slice(RANDOM_LENGTH)
  }
  return /^[A-Za-z0-9_-]{20,}$/.test(body)
}

/** Short random id for one API request, e.g. "req_3Fj8WqPz0b2KdL9xYv1m". */
export function newRequestId() {
  let id = "req_"
  for (let index = 0; index < 20; index++) id += BASE62[randomInt(BASE62.length)]
  return id
}
