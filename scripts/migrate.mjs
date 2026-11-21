// Applies the SQL migrations in ./drizzle. Runs before every Vercel build
// (see "vercel-build" in package.json) and via `npm run db:migrate` locally.
import { existsSync } from "node:fs"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import pg from "pg"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")

const url =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL

if (!url) {
  console.error(
    "No database configured. Set DATABASE_URL (for local development run `npm run db:local` and follow its output)."
  )
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: url, max: 1 })
try {
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" })
  console.log("Database is up to date.")
} catch (error) {
  console.error("Migration failed:", error)
  process.exitCode = 1
} finally {
  await pool.end()
}
