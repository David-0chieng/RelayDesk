import "server-only"

import { lookup } from "node:dns/promises"
import { request as httpRequest } from "node:http"
import { request as httpsRequest } from "node:https"
import { isIP } from "node:net"

/**
 * Outgoing connections to addresses that come from outside: webhook URLs and email servers that admins
 * type in, and attachment links that arrive in webhooks. In production each one is resolved once,
 * refused if any address isn't on the public internet, and made to the address that was checked, so a
 * DNS answer that changes in between (DNS rebinding) can't point it at RelayDesk's own network.
 * Development allows local addresses, for test servers on the same machine.
 */

export class UnsafeAddressError extends Error {}

const isProduction = () => process.env.NODE_ENV === "production"

function privateIpv4(address: string) {
  const [a, b, c] = address.split(".").map(Number)
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, including cloud metadata services
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved and broadcast
  )
}

/** The eight 16-bit groups of a valid IPv6 address. */
function ipv6Groups(address: string): number[] {
  let text = address.toLowerCase().split("%")[0]
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text)
  if (dotted) {
    const [, a, b, c, d] = dotted.map(Number)
    text = `${text.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head, tail] = text.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const middle = tail === undefined ? [] : Array(8 - left.length - right.length).fill("0")
  return [...left, ...middle, ...right].map((group) => parseInt(group, 16))
}

const ipv4From = (high: number, low: number) => `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`

function privateIpv6(address: string) {
  const groups = ipv6Groups(address)
  const zeros = (from: number, to: number) => groups.slice(from, to).every((group) => group === 0)
  if (zeros(0, 8) || (zeros(0, 7) && groups[7] === 1)) return true // unspecified, loopback
  if (zeros(0, 5) && (groups[5] === 0xffff || groups[5] === 0)) return privateIpv4(ipv4From(groups[6], groups[7])) // IPv4-mapped or -compatible
  if (groups[0] === 0x64 && groups[1] === 0xff9b && zeros(2, 6)) return privateIpv4(ipv4From(groups[6], groups[7])) // NAT64
  if (groups[0] === 0x2002) return privateIpv4(ipv4From(groups[1], groups[2])) // 6to4
  return (
    (groups[0] & 0xfe00) === 0xfc00 || // unique local
    (groups[0] & 0xffc0) === 0xfe80 || // link-local
    (groups[0] & 0xff00) === 0xff00 || // multicast
    (groups[0] === 0x2001 && groups[1] === 0x0db8) // documentation
  )
}

/** Whether an IP address is anything other than an ordinary address on the public internet. */
export function isPrivateAddress(address: string) {
  const version = isIP(address)
  if (version === 4) return privateIpv4(address)
  if (version === 6) return privateIpv6(address)
  return true
}

/** The address to connect to for `hostname`, if every address it resolves to is public. */
export async function resolvePublic(hostname: string): Promise<{ address: string; family: 4 | 6 }> {
  const host = hostname.replace(/^\[|\]$/g, "")
  const version = isIP(host)
  const addresses = version ? [{ address: host, family: version }] : await lookup(host, { all: true }).catch(() => [])
  if (!addresses.length) throw new UnsafeAddressError(`${hostname} doesn't resolve to an address.`)
  if (addresses.some((entry) => isPrivateAddress(entry.address))) throw new UnsafeAddressError(`${hostname} is on a private network, which RelayDesk doesn't connect to.`)
  return { address: addresses[0].address, family: addresses[0].family === 6 ? 6 : 4 }
}

/**
 * Where to connect for a server an admin typed in (an email inbox's SMTP or IMAP server). In production
 * that's the checked address, with `servername` so TLS still verifies the certificate for the name.
 */
export async function connectTarget(hostname: string): Promise<{ host: string; servername?: string }> {
  if (!isProduction()) return { host: hostname }
  const { address } = await resolvePublic(hostname)
  return isIP(hostname) ? { host: address } : { host: address, servername: hostname }
}

export interface PublicFetchInit {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeoutMs?: number
  /** The most to read of the response body; 0 skips the body (only the status is needed). */
  maxBytes?: number
}

const NO_BODY = new Set([204, 205, 304])

/**
 * fetch() for addresses from outside. In production it only allows https, refuses private addresses,
 * connects to the address it checked and never follows redirects (a 3xx comes back as it is).
 */
export async function publicFetch(raw: string, init: PublicFetchInit = {}, options: { production?: boolean } = {}): Promise<Response> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new UnsafeAddressError("That isn't a full address, starting with https://.")
  }
  const production = options.production ?? isProduction()
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !production)) throw new UnsafeAddressError("Only https:// addresses can be used.")
  if (!production) {
    const response = await fetch(url, { method: init.method, headers: init.headers, body: init.body, redirect: "manual", signal: AbortSignal.timeout(init.timeoutMs ?? 20_000) })
    const length = Number(response.headers.get("content-length") ?? 0)
    if (init.maxBytes && length > init.maxBytes) {
      await response.body?.cancel()
      throw new Error("The response is too large.")
    }
    return response
  }
  return pinnedRequest(url, await resolvePublic(url.hostname), init)
}

function pinnedRequest(url: URL, target: { address: string; family: 4 | 6 }, init: PublicFetchInit): Promise<Response> {
  const maxBytes = init.maxBytes ?? 25 * 1024 * 1024
  const send = url.protocol === "https:" ? httpsRequest : httpRequest
  return new Promise((resolve, reject) => {
    const request = send(
      url,
      {
        method: init.method ?? "GET",
        headers: init.headers,
        // Whatever the name resolves to now, connect to the address that was checked. TLS still checks the certificate for the name.
        lookup: (_hostname, options, callback) =>
          options.all ? (callback as (error: null, addresses: { address: string; family: number }[]) => void)(null, [target]) : callback(null, target.address, target.family),
        timeout: init.timeoutMs ?? 20_000,
      },
      (response) => {
        const status = response.statusCode ?? 502
        const headers = new Headers()
        for (const [name, value] of Object.entries(response.headers)) {
          if (Array.isArray(value)) for (const item of value) headers.append(name, item)
          else if (value !== undefined) headers.set(name, value)
        }
        const finish = (body: Uint8Array<ArrayBuffer> | null) => resolve(new Response(NO_BODY.has(status) ? null : body, { status, statusText: response.statusMessage, headers }))
        if (maxBytes === 0) {
          response.resume()
          return finish(null)
        }
        const length = Number(response.headers["content-length"] ?? 0)
        if (length > maxBytes) return request.destroy(new Error("The response is too large."))
        const chunks: Buffer[] = []
        let size = 0
        response.on("data", (chunk: Buffer) => {
          size += chunk.length
          if (size > maxBytes) request.destroy(new Error("The response is too large."))
          else chunks.push(chunk)
        })
        response.on("end", () => finish(new Uint8Array(Buffer.concat(chunks))))
        response.on("error", reject)
      }
    )
    request.on("timeout", () => request.destroy(new Error("The request timed out.")))
    request.on("error", reject)
    request.end(init.body)
  })
}
