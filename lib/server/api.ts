import "server-only"

import { z } from "zod"

import { getSession, touchSession, type SessionContext } from "./auth/session"

/** An error with an HTTP status, turned into a JSON response by `route()`. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
    /** Machine-readable reason for the public API, e.g. "invalid_json". */
    public code?: string
  ) {
    super(message)
  }
}

export const badRequest = (message: string, fields?: Record<string, string>) => new HttpError(400, message, fields)
export const notFound = (what = "That item") => new HttpError(404, `${what} wasn't found.`)
export const forbidden = (message = "You don't have permission to do that.") => new HttpError(403, message)

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, init)
}

/** Field messages keyed by the first path segment, for showing next to form inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    // Unexpected fields at the top level are reported under their own names.
    if (issue.code === "unrecognized_keys" && !issue.path.length) {
      for (const name of issue.keys) fields[name] ??= "Unknown field. Check the spelling against the docs."
      continue
    }
    const key = String(issue.path[0] ?? "form")
    fields[key] ??= issue.message
  }
  return fields
}

/** Plainer wording than Zod's default for a missing field; messages set on a schema still win. */
const parseErrors = { error: (issue: { code: string; input?: unknown }) => (issue.code === "invalid_type" && issue.input === undefined ? "This field is required." : undefined) }

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value, parseErrors)
  if (!result.success) throw new HttpError(400, "Some fields need attention.", fieldErrors(result.error), "validation_failed")
  return result.data
}

export async function readJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new HttpError(400, "Expected a JSON body.", undefined, "invalid_json")
  }
  return parse(schema, body)
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Signed-in agent for an API request. State-changing requests must come from this site:
 * the session cookie is SameSite=Lax, and the Origin check is a second line of defence.
 */
export async function authenticate(request: Request, options: { admin?: boolean } = {}): Promise<SessionContext> {
  if (!SAFE_METHODS.has(request.method)) {
    const origin = request.headers.get("origin")
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
    if (origin && host) {
      let originHost = ""
      try {
        originHost = new URL(origin).host
      } catch {}
      if (originHost !== host) throw forbidden("Cross-site requests aren't allowed.")
    }
  }
  const session = await getSession()
  if (!session) throw new HttpError(401, "You're signed out. Sign in again to continue.")
  if (options.admin && session.role !== "admin") throw forbidden("Only admins can do that.")
  await touchSession(session)
  return session
}

type RouteContext<P> = { params: Promise<P> }

/** Wraps a Route Handler so thrown HttpErrors (and unexpected errors) become JSON responses. */
export function route<P = Record<string, string>>(
  handler: (request: Request, context: RouteContext<P>) => Promise<Response>
) {
  return async (request: Request, context: RouteContext<P>) => {
    try {
      return await handler(request, context)
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ error: error.message, fields: error.fields }, { status: error.status })
      }
      // redirect()/notFound() from next/navigation work by throwing; let them through.
      if (error && typeof error === "object" && "digest" in error) throw error
      console.error(`[api] ${request.method} ${new URL(request.url).pathname} failed:`, error)
      return json({ error: "Something went wrong on our side. Please try again." }, { status: 500 })
    }
  }
}
