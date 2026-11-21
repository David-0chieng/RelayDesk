import "server-only"

import { sql } from "drizzle-orm"

import { db } from "./db"

/**
 * Fixed-window rate limit kept in Postgres, so it holds across every server instance.
 * Returns whether this attempt is allowed, how many attempts the window has seen and when it resets.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const result = await db.execute<{ count: number; reset_at: Date }>(sql`
    insert into rate_limits (key, count, reset_at)
    values (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
    on conflict (key) do update set
      count = case when rate_limits.reset_at <= now() then 1 else rate_limits.count + 1 end,
      reset_at = case when rate_limits.reset_at <= now() then now() + make_interval(secs => ${windowSeconds}) else rate_limits.reset_at end
    returning count, reset_at
  `)
  const row = result.rows[0]
  return { allowed: row.count <= limit, count: Number(row.count), resetAt: new Date(row.reset_at) }
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || headers.get("x-real-ip") || "unknown"
}
