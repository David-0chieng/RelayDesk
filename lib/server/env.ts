import "server-only"

/** Public base URL, used in emails, webhook URLs and the widget install snippet. */
export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim().replace(/\/+$/, "")
  if (explicit) return explicit
  if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return "http://localhost:3000"
}

export function appSecret(): string {
  const secret = process.env.APP_SECRET
  if (!secret || secret.length < 32) {
    throw new Error(
      "APP_SECRET must be set to a random value of at least 32 characters, e.g. the output of `openssl rand -base64 32`."
    )
  }
  return secret
}

export const isProduction = process.env.NODE_ENV === "production"

/** Base URLs for Meta's APIs; overridable so tests can point them at a local mock. */
export const META_GRAPH_URL = (process.env.META_GRAPH_URL ?? "https://graph.facebook.com").replace(/\/+$/, "")
export const INSTAGRAM_GRAPH_URL = (process.env.INSTAGRAM_GRAPH_URL ?? "https://graph.instagram.com").replace(/\/+$/, "")
export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION ?? "v27.0"
