import "server-only"

import { attachDatabasePool } from "@vercel/functions"
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "./schema"

export type Database = NodePgDatabase<typeof schema>
/** A database handle or an open transaction. */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0] | Database

// Kept on globalThis so dev hot reloads and separately bundled routes share one pool.
const globalForDb = globalThis as unknown as { relaydeskPool?: Pool; relaydeskDb?: Database }

function connectionString() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Locally, run `npm run db:local` and add the printed DATABASE_URL to .env.local. On Vercel, connect a Postgres database (e.g. Neon) to the project."
    )
  }
  return url
}

export function getPool(): Pool {
  if (!globalForDb.relaydeskPool) {
    const pool = new Pool({
      connectionString: connectionString(),
      max: Number(process.env.DATABASE_POOL_SIZE ?? (process.env.VERCEL ? 5 : 10)),
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    })
    pool.on("error", (error) => console.error("[db] idle client error:", error.message))
    // On Vercel Fluid compute this releases idle clients before an instance is suspended.
    if (process.env.VERCEL) attachDatabasePool(pool)
    globalForDb.relaydeskPool = pool
  }
  return globalForDb.relaydeskPool
}

function getDb(): Database {
  globalForDb.relaydeskDb ??= drizzle(getPool(), { schema, casing: "snake_case" })
  return globalForDb.relaydeskDb
}

/** Lazily connected, so importing this module never needs DATABASE_URL (e.g. during `next build`). */
export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    const real = getDb()
    const value = Reflect.get(real, property, real)
    return typeof value === "function" ? value.bind(real) : value
  },
})

export { schema }
