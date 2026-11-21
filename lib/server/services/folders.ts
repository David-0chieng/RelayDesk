import "server-only"

import { and, asc, eq, sql } from "drizzle-orm"

import type { FolderDTO } from "@/lib/shared/dto"

import { badRequest, notFound } from "../api"
import { db, schema } from "../db"
import { publishNow } from "../realtime/publish"

const MAX_FOLDERS = 50
const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value)

/** The inbox URL parameters a folder may save, and what each may hold. */
const FILTERS: Record<string, (value: string) => boolean> = {
  view: (value) => ["mine", "unassigned", "all", "mentions"].includes(value),
  status: (value) => ["open", "pending", "snoozed", "resolved", "all"].includes(value),
  inbox: isUuid,
  team: isUuid,
  label: isUuid,
  priority: (value) => ["low", "medium", "high", "urgent"].includes(value),
  unread: (value) => value === "1",
  sort: (value) => ["newest", "oldest", "waiting", "priority"].includes(value),
  q: (value) => value.length > 0 && value.length <= 200,
}

/** Keeps only the filters a folder can hold, dropping anything unknown or malformed. */
export function cleanFilters(input: Record<string, unknown>): Record<string, string> {
  const filters: Record<string, string> = {}
  for (const [key, raw] of Object.entries(input)) {
    const value = typeof raw === "string" ? raw.trim() : ""
    if (FILTERS[key]?.(value)) filters[key] = value
  }
  return filters
}

const folderDTO = (row: typeof schema.savedViews.$inferSelect): FolderDTO => ({ id: row.id, name: row.name, filters: row.filters })

const cleanName = (name: string) => {
  const value = name.trim().replace(/\s+/g, " ").slice(0, 60)
  if (!value) throw badRequest("Give the folder a name.", { name: "Required." })
  return value
}

/** Other tabs the person has open pick up the change. */
const changed = (workspaceId: string, userId: string) =>
  publishNow(workspaceId, [{ audience: `user:${userId}`, type: "workspace.updated", payload: { section: "folders" } }])

export async function listFolders(workspaceId: string, userId: string): Promise<FolderDTO[]> {
  const rows = await db
    .select()
    .from(schema.savedViews)
    .where(and(eq(schema.savedViews.workspaceId, workspaceId), eq(schema.savedViews.userId, userId)))
    .orderBy(asc(schema.savedViews.position), asc(schema.savedViews.createdAt))
  return rows.map(folderDTO)
}

export async function createFolder(workspaceId: string, userId: string, input: { name: string; filters: Record<string, unknown> }) {
  const mine = and(eq(schema.savedViews.workspaceId, workspaceId), eq(schema.savedViews.userId, userId))
  if ((await db.$count(schema.savedViews, mine)) >= MAX_FOLDERS) throw badRequest(`You can have up to ${MAX_FOLDERS} folders. Delete one you don't use first.`)
  const [{ last }] = await db.select({ last: sql<number>`coalesce(max(${schema.savedViews.position}), -1)::int` }).from(schema.savedViews).where(mine)
  const [row] = await db
    .insert(schema.savedViews)
    .values({ workspaceId, userId, name: cleanName(input.name), filters: cleanFilters(input.filters), position: last + 1 })
    .returning()
  await changed(workspaceId, userId)
  return folderDTO(row)
}

export async function updateFolder(workspaceId: string, userId: string, id: string, input: { name?: string; filters?: Record<string, unknown> }) {
  const changes: Partial<typeof schema.savedViews.$inferInsert> = {}
  if (input.name !== undefined) changes.name = cleanName(input.name)
  if (input.filters !== undefined) changes.filters = cleanFilters(input.filters)
  if (!Object.keys(changes).length) throw badRequest("Nothing to change.")
  const [row] = await db
    .update(schema.savedViews)
    .set(changes)
    .where(and(eq(schema.savedViews.id, id), eq(schema.savedViews.workspaceId, workspaceId), eq(schema.savedViews.userId, userId)))
    .returning()
  if (!row) throw notFound("That folder")
  await changed(workspaceId, userId)
  return folderDTO(row)
}

export async function deleteFolder(workspaceId: string, userId: string, id: string) {
  const [row] = await db
    .delete(schema.savedViews)
    .where(and(eq(schema.savedViews.id, id), eq(schema.savedViews.workspaceId, workspaceId), eq(schema.savedViews.userId, userId)))
    .returning({ id: schema.savedViews.id })
  if (!row) throw notFound("That folder")
  await changed(workspaceId, userId)
}
