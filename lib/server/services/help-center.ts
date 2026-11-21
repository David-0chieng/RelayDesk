import "server-only"

import { and, asc, desc, eq, inArray, ne, sql, type SQL } from "drizzle-orm"
import { Marked } from "marked"
import sanitizeHtml from "sanitize-html"

import { badRequest, notFound } from "../api"
import { workspaceSettings } from "../auth/session"
import { db, schema } from "../db"
import { demoEnabled } from "../demo/accounts"

type ArticleRow = typeof schema.kbArticles.$inferSelect
type CategoryRow = typeof schema.kbCategories.$inferSelect

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "")

/* ───────────── Rendering ───────────── */

const markdown = new Marked({ gfm: true, breaks: false })

const ARTICLE_HTML: sanitizeHtml.IOptions = {
  allowedTags: ["h2", "h3", "h4", "p", "br", "hr", "strong", "em", "del", "s", "a", "ul", "ol", "li", "blockquote", "code", "pre", "img", "table", "thead", "tbody", "tr", "th", "td", "kbd", "sup", "sub"],
  allowedAttributes: {
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "loading"],
    h2: ["id"],
    h3: ["id"],
    th: ["align"],
    td: ["align"],
    ol: ["start"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: /^https?:/i.test(attribs.href ?? "") ? { ...attribs, target: "_blank", rel: "noopener noreferrer" } : attribs,
    }),
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
  },
}

const decodeEntities = (text: string) =>
  text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" })[entity] ?? entity)

export interface TocEntry {
  id: string
  text: string
  level: number
}

/** Markdown to safe HTML, with ids on headings for the "On this page" links. Top-level headings become h2. */
export function renderArticle(source: string): { html: string; toc: TocEntry[] } {
  const raw = markdown.parse(source, { async: false }) as string
  const seen = new Map<string, number>()
  const toc: TocEntry[] = []
  const withIds = raw.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_match, level: string, inner: string) => {
    const depth = Math.min(Math.max(Number(level), 2), 4)
    const text = decodeEntities(inner.replace(/<[^>]+>/g, "")).trim()
    const base = slugify(text) || "section"
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    const id = count ? `${base}-${count + 1}` : base
    if (depth <= 3) toc.push({ id, text, level: depth })
    return `<h${depth} id="${id}">${inner}</h${depth}>`
  })
  return { html: sanitizeHtml(withIds, ARTICLE_HTML), toc }
}

const textOf = (html: string) => decodeEntities(sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })).replace(/\s+/g, " ").trim()
const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1).replace(/\s+\S*$/, "")}…` : text)

/** The article's opening paragraphs as plain text, for lists and link previews. */
export function excerptFrom(source: string, length = 180) {
  const html = markdown.parse(source, { async: false }) as string
  const blocks = [...html.matchAll(/<(p|h[1-6]|ul|ol|pre|blockquote|table)[\s>][\s\S]*?<\/\1>/g)]
  const opening: string[] = []
  for (const block of blocks) {
    if (block[1] !== "p") break
    opening.push(textOf(block[0]))
    if (opening.join(" ").length >= length) break
  }
  const firstParagraph = blocks.find((block) => block[1] === "p")
  return clip(opening.join(" ") || (firstParagraph ? textOf(firstParagraph[0]) : textOf(html)), length)
}

/** All the article's text, with headings and list items kept apart so snippets read naturally. */
function plainText(source: string) {
  const html = (markdown.parse(source, { async: false }) as string).replace(/<\/(p|h[1-6]|li|blockquote|pre|tr)>/g, " · </$1>")
  return textOf(html).replace(/(\s·)+\s*$/, "").replace(/·\s+·/g, "·")
}

/* ───────────── Admin ───────────── */

export interface ArticleListItem {
  id: string
  title: string
  slug: string
  categoryId: string | null
  status: "draft" | "published"
  views: number
  helpfulYes: number
  helpfulNo: number
  author: string | null
  updatedAt: string
  publishedAt: string | null
}

const listItem = (row: ArticleRow, author: string | null): ArticleListItem => ({
  id: row.id,
  title: row.title,
  slug: row.slug,
  categoryId: row.categoryId,
  status: row.status,
  views: row.views,
  helpfulYes: row.helpfulYes,
  helpfulNo: row.helpfulNo,
  author,
  updatedAt: row.updatedAt.toISOString(),
  publishedAt: row.publishedAt?.toISOString() ?? null,
})

export async function listArticles(workspaceId: string, filters: { q?: string | null; status?: "draft" | "published" | null; categoryId?: string | null; limit?: number } = {}) {
  const conditions: SQL[] = [eq(schema.kbArticles.workspaceId, workspaceId)]
  if (filters.status) conditions.push(eq(schema.kbArticles.status, filters.status))
  if (filters.categoryId === "none") conditions.push(sql`${schema.kbArticles.categoryId} is null`)
  else if (filters.categoryId) conditions.push(eq(schema.kbArticles.categoryId, filters.categoryId))
  const q = filters.q?.trim()
  if (q) conditions.push(sql`(${schema.kbArticles.title} ilike ${`%${q}%`} or ${schema.kbArticles.body} ilike ${`%${q}%`})`)
  const rows = await db
    .select({ article: schema.kbArticles, author: schema.users.name })
    .from(schema.kbArticles)
    .leftJoin(schema.users, eq(schema.users.id, schema.kbArticles.authorId))
    .where(and(...conditions))
    .orderBy(desc(schema.kbArticles.updatedAt))
    .limit(Math.min(filters.limit ?? 500, 500))
  return rows.map((row) => listItem(row.article, row.author))
}

export async function getArticle(workspaceId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound("That article")
  const [row] = await db
    .select()
    .from(schema.kbArticles)
    .where(and(eq(schema.kbArticles.id, id), eq(schema.kbArticles.workspaceId, workspaceId)))
    .limit(1)
  if (!row) throw notFound("That article")
  return row
}

async function categoryInWorkspace(workspaceId: string, categoryId: string | null | undefined) {
  if (!categoryId) return null
  const [category] = await db
    .select({ id: schema.kbCategories.id })
    .from(schema.kbCategories)
    .where(and(eq(schema.kbCategories.id, categoryId), eq(schema.kbCategories.workspaceId, workspaceId)))
  if (!category) throw badRequest("That category doesn't exist anymore.", { categoryId: "Pick another category." })
  return category.id
}

/** A free slug: the wanted one, or the same with -2, -3… when it's taken by another row. */
async function freeSlug(wanted: string, taken: (slug: string) => Promise<boolean>) {
  for (let attempt = 1; attempt < 50; attempt++) {
    const slug = attempt === 1 ? wanted : `${wanted}-${attempt}`
    if (!(await taken(slug))) return slug
  }
  return `${wanted}-${Date.now().toString(36)}`
}

export interface ArticleInput {
  title: string
  slug?: string
  categoryId?: string | null
  excerpt?: string
  body: string
  status: "draft" | "published"
}

export async function saveArticle(workspaceId: string, authorId: string, id: string | null, input: ArticleInput) {
  const title = input.title.trim().replace(/\s+/g, " ").slice(0, 160)
  if (!title) throw badRequest("Give the article a title.", { title: "Required." })
  if (input.status === "published" && !input.body.trim()) throw badRequest("Write the article before publishing it.", { body: "Required to publish." })
  const existing = id ? await getArticle(workspaceId, id) : null
  const categoryId = await categoryInWorkspace(workspaceId, input.categoryId)

  const custom = input.slug?.trim() ? slugify(input.slug) : ""
  if (input.slug?.trim() && !custom) throw badRequest("Use letters or numbers in the address.", { slug: "Letters, numbers and dashes." })
  const taken = async (slug: string) =>
    (await db.$count(schema.kbArticles, and(eq(schema.kbArticles.workspaceId, workspaceId), eq(schema.kbArticles.slug, slug), existing ? ne(schema.kbArticles.id, existing.id) : undefined))) > 0
  let slug: string
  if (custom) {
    if (await taken(custom)) throw badRequest("Another article already uses this address.", { slug: "Already used." })
    slug = custom
  } else {
    slug = existing?.slug ?? (await freeSlug(slugify(title) || "article", taken))
  }

  const now = new Date()
  const values = {
    title,
    slug,
    categoryId,
    excerpt: (input.excerpt ?? "").trim().slice(0, 300),
    body: input.body.slice(0, 200_000),
    status: input.status,
    updatedAt: now,
    publishedAt: input.status === "published" ? (existing?.publishedAt ?? now) : null,
  }
  if (existing) {
    await db.update(schema.kbArticles).set(values).where(eq(schema.kbArticles.id, existing.id))
    return existing.id
  }
  const [created] = await db.insert(schema.kbArticles).values({ workspaceId, authorId, ...values }).returning({ id: schema.kbArticles.id })
  return created.id
}

export async function deleteArticle(workspaceId: string, id: string) {
  await db.delete(schema.kbArticles).where(and(eq(schema.kbArticles.id, id), eq(schema.kbArticles.workspaceId, workspaceId)))
}

export interface CategoryListItem {
  id: string
  name: string
  slug: string
  description: string
  articles: number
  published: number
}

export async function listCategories(workspaceId: string): Promise<CategoryListItem[]> {
  const rows = await db
    .select({
      category: schema.kbCategories,
      articles: sql<number>`(select count(*)::int from kb_articles a where a.category_id = "kb_categories"."id")`,
      published: sql<number>`(select count(*)::int from kb_articles a where a.category_id = "kb_categories"."id" and a.status = 'published')`,
    })
    .from(schema.kbCategories)
    .where(eq(schema.kbCategories.workspaceId, workspaceId))
    .orderBy(asc(schema.kbCategories.position), asc(schema.kbCategories.createdAt))
  return rows.map(({ category, articles, published }) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    articles,
    published,
  }))
}

export async function saveCategory(workspaceId: string, id: string | null, input: { name: string; description?: string }) {
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 60)
  if (!name) throw badRequest("Give the category a name.", { name: "Required." })
  const description = (input.description ?? "").trim().slice(0, 300)
  if (id) {
    const [updated] = await db
      .update(schema.kbCategories)
      .set({ name, description })
      .where(and(eq(schema.kbCategories.id, id), eq(schema.kbCategories.workspaceId, workspaceId)))
      .returning({ id: schema.kbCategories.id })
    if (!updated) throw notFound("That category")
    return updated.id
  }
  const slug = await freeSlug(slugify(name) || "category", async (candidate) =>
    (await db.$count(schema.kbCategories, and(eq(schema.kbCategories.workspaceId, workspaceId), eq(schema.kbCategories.slug, candidate)))) > 0
  )
  const [{ last }] = await db
    .select({ last: sql<number>`coalesce(max(${schema.kbCategories.position}), -1)::int` })
    .from(schema.kbCategories)
    .where(eq(schema.kbCategories.workspaceId, workspaceId))
  const [created] = await db.insert(schema.kbCategories).values({ workspaceId, name, slug, description, position: last + 1 }).returning({ id: schema.kbCategories.id })
  return created.id
}

/** Moves a category one place up or down in the help center's order. */
export async function moveCategory(workspaceId: string, id: string, direction: "up" | "down") {
  const categories = await db
    .select({ id: schema.kbCategories.id })
    .from(schema.kbCategories)
    .where(eq(schema.kbCategories.workspaceId, workspaceId))
    .orderBy(asc(schema.kbCategories.position), asc(schema.kbCategories.createdAt))
  const order = categories.map((category) => category.id)
  const index = order.indexOf(id)
  if (index < 0) throw notFound("That category")
  const target = direction === "up" ? index - 1 : index + 1
  if (target < 0 || target >= order.length) return
  ;[order[index], order[target]] = [order[target], order[index]]
  await db.transaction(async (tx) => {
    for (const [position, categoryId] of order.entries()) {
      await tx.update(schema.kbCategories).set({ position }).where(eq(schema.kbCategories.id, categoryId))
    }
  })
}

export async function deleteCategory(workspaceId: string, id: string) {
  await db.delete(schema.kbCategories).where(and(eq(schema.kbCategories.id, id), eq(schema.kbCategories.workspaceId, workspaceId)))
}

/* ───────────── Public help center ───────────── */

export interface PublicHelpCenter {
  workspaceId: string
  name: string
  slug: string
  title: string
  intro: string
  accentColor: string
  enabled: boolean
  widgetToken: string | null
  demo: boolean
}

export async function helpCenterBySlug(slug: string): Promise<PublicHelpCenter | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null
  const [workspace] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.slug, slug)).limit(1)
  if (!workspace || (workspace.demo && !demoEnabled())) return null
  const settings = workspaceSettings(workspace.settings).helpCenter
  const [widget] = await db
    .select({ token: schema.inboxes.publicToken })
    .from(schema.inboxes)
    .where(and(eq(schema.inboxes.workspaceId, workspace.id), eq(schema.inboxes.channel, "widget"), eq(schema.inboxes.enabled, true)))
    .orderBy(asc(schema.inboxes.createdAt))
    .limit(1)
  return {
    workspaceId: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    title: settings.title,
    intro: settings.intro,
    accentColor: settings.accentColor,
    enabled: settings.enabled,
    widgetToken: widget?.token ?? null,
    demo: workspace.demo,
  }
}

export interface PublicArticleLink {
  title: string
  slug: string
  excerpt: string
  categoryName: string | null
}

const published = (workspaceId: string) => and(eq(schema.kbArticles.workspaceId, workspaceId), eq(schema.kbArticles.status, "published"))

const linkOf = (row: ArticleRow, categoryName: string | null = null): PublicArticleLink => ({
  title: row.title,
  slug: row.slug,
  excerpt: row.excerpt || excerptFrom(row.body),
  categoryName,
})

export async function helpHome(workspaceId: string) {
  const categories = (await listCategories(workspaceId)).filter((category) => category.published > 0)
  const rows = await db
    .select({ article: schema.kbArticles, category: schema.kbCategories.name })
    .from(schema.kbArticles)
    .leftJoin(schema.kbCategories, eq(schema.kbCategories.id, schema.kbArticles.categoryId))
    .where(published(workspaceId))
    .orderBy(desc(schema.kbArticles.views), asc(schema.kbArticles.title))
  const top = new Map<string, PublicArticleLink[]>()
  for (const row of [...rows].sort((a, b) => a.article.position - b.article.position || a.article.title.localeCompare(b.article.title))) {
    const key = row.article.categoryId ?? ""
    const list = top.get(key) ?? []
    if (list.length < 4) list.push(linkOf(row.article, row.category))
    top.set(key, list)
  }
  return {
    categories: categories.map((category) => ({ ...category, top: top.get(category.id) ?? [] })),
    uncategorized: top.get("") ?? [],
    popular: rows.slice(0, 6).map((row) => linkOf(row.article, row.category)),
    total: rows.length,
  }
}

export async function helpCategory(workspaceId: string, slug: string) {
  const [category] = await db
    .select()
    .from(schema.kbCategories)
    .where(and(eq(schema.kbCategories.workspaceId, workspaceId), eq(schema.kbCategories.slug, slug)))
    .limit(1)
  if (!category) return null
  const rows = await db
    .select()
    .from(schema.kbArticles)
    .where(and(published(workspaceId), eq(schema.kbArticles.categoryId, category.id)))
    .orderBy(asc(schema.kbArticles.position), asc(schema.kbArticles.title))
  return { category, articles: rows.map((row) => linkOf(row, category.name)) }
}

export async function helpArticle(workspaceId: string, slug: string, options: { includeDrafts?: boolean } = {}) {
  const [row] = await db
    .select({ article: schema.kbArticles, category: schema.kbCategories })
    .from(schema.kbArticles)
    .leftJoin(schema.kbCategories, eq(schema.kbCategories.id, schema.kbArticles.categoryId))
    .where(
      and(
        eq(schema.kbArticles.workspaceId, workspaceId),
        eq(schema.kbArticles.slug, slug),
        options.includeDrafts ? undefined : eq(schema.kbArticles.status, "published")
      )
    )
    .limit(1)
  if (!row) return null
  const related = row.article.categoryId
    ? await db
        .select()
        .from(schema.kbArticles)
        .where(and(published(workspaceId), eq(schema.kbArticles.categoryId, row.article.categoryId), ne(schema.kbArticles.id, row.article.id)))
        .orderBy(desc(schema.kbArticles.views))
        .limit(5)
    : []
  return {
    article: row.article,
    category: row.category as CategoryRow | null,
    rendered: renderArticle(row.article.body),
    related: related.map((article) => linkOf(article, row.category?.name ?? null)),
  }
}

export interface SearchHit extends PublicArticleLink {
  /** Plain text around the first match; the UI highlights `terms` in it. */
  snippet: string
  terms: string[]
}

/** A short window of plain text around the first place the query appears. */
function snippetAround(plain: string, terms: string[], length = 200) {
  const lower = plain.toLowerCase()
  const stems = terms.map((term) => term.slice(0, Math.max(4, term.length - 2)))
  const hits = stems.map((stem) => lower.indexOf(stem)).filter((index) => index >= 0)
  const at = hits.length ? Math.min(...hits) : 0
  const start = Math.max(0, at - 60)
  let text = plain.slice(start, start + length)
  if (start > 0) text = `…${text.replace(/^\S*\s/, "").replace(/^[\s·]+/, "")}`
  if (start + length < plain.length) text = `${text.replace(/\s+\S*$/, "").replace(/[\s·]+$/, "")}…`
  return text
}

/** Full-text search over published articles, with a title match as a fallback for partial words. */
export async function searchHelp(workspaceId: string, query: string, limit = 20): Promise<SearchHit[]> {
  const q = query.trim().slice(0, 200)
  if (!q) return []
  const document = sql`to_tsvector('english', ${schema.kbArticles.title} || ' ' || ${schema.kbArticles.body})`
  const tsquery = sql`websearch_to_tsquery('english', ${q})`
  const rank = sql<number>`ts_rank(${document}, ${tsquery}) + case when ${schema.kbArticles.title} ilike ${`%${q}%`} then 1 else 0 end`
  const rows = await db
    .select({ article: schema.kbArticles, category: schema.kbCategories.name })
    .from(schema.kbArticles)
    .leftJoin(schema.kbCategories, eq(schema.kbCategories.id, schema.kbArticles.categoryId))
    .where(and(published(workspaceId), sql`(${document} @@ ${tsquery} or ${schema.kbArticles.title} ilike ${`%${q}%`})`))
    .orderBy(desc(rank), desc(schema.kbArticles.views))
    .limit(limit)
  const terms = [...new Set(q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((term) => term.length >= 2))]
  return rows.map((row) => ({
    ...linkOf(row.article, row.category),
    snippet: snippetAround(plainText(row.article.body), terms),
    terms,
  }))
}

export async function recordArticleEvent(articleId: string, event: "view" | "helpful" | "not_helpful") {
  const changes =
    event === "view"
      ? { views: sql`${schema.kbArticles.views} + 1` }
      : event === "helpful"
        ? { helpfulYes: sql`${schema.kbArticles.helpfulYes} + 1` }
        : { helpfulNo: sql`${schema.kbArticles.helpfulNo} + 1` }
  await db
    .update(schema.kbArticles)
    .set(changes)
    .where(and(eq(schema.kbArticles.id, articleId), eq(schema.kbArticles.status, "published")))
}

/** Published articles with these ids, for the composer's "insert article" picker. */
export async function articlesByIds(workspaceId: string, ids: string[]) {
  if (!ids.length) return []
  return db.select().from(schema.kbArticles).where(and(published(workspaceId), inArray(schema.kbArticles.id, ids)))
}
