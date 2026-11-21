"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  IconArrowLeft,
  IconBold,
  IconCode,
  IconExternalLink,
  IconH2,
  IconH3,
  IconItalic,
  IconLink,
  IconList,
  IconListNumbers,
  IconLoader2,
  IconPhoto,
  IconQuote,
} from "@tabler/icons-react"

import type { AttachmentDTO } from "@/lib/shared/dto"
import { api, errorMessage } from "@/lib/client/api"
import { formatRelative } from "@/lib/client/format"
import { useToast } from "@/lib/client/toast"
import { useNow } from "@/components/desk/parts"
import { ConfirmButton, Field, inputClass, primaryButton, textareaClass } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface EditableArticle {
  id: string
  title: string
  slug: string
  categoryId: string | null
  excerpt: string
  body: string
  status: "draft" | "published"
  views: number
  helpfulYes: number
  helpfulNo: number
  updatedAt: string
}

type Draft = Pick<EditableArticle, "title" | "slug" | "categoryId" | "excerpt" | "body">

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)

const toolButton = "inline-flex size-8 items-center justify-center rounded-md text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink disabled:opacity-40"

export function ArticleEditor({ article, categories, articlesUrl }: { article: EditableArticle | null; categories: { id: string; name: string }[]; articlesUrl: string }) {
  const router = useRouter()
  const toast = useToast()
  const now = useNow()
  const initial: Draft = article
    ? { title: article.title, slug: article.slug, categoryId: article.categoryId, excerpt: article.excerpt, body: article.body }
    : { title: "", slug: "", categoryId: categories[0]?.id ?? null, excerpt: "", body: "" }
  const [draft, setDraft] = useState<Draft>(initial)
  const [saved, setSaved] = useState<Draft>(initial)
  const [status, setStatus] = useState<"draft" | "published">(article?.status ?? "draft")
  const [slugTouched, setSlugTouched] = useState(Boolean(article))
  const [mode, setMode] = useState<"write" | "preview">("write")
  const [preview, setPreview] = useState<{ html: string; loading: boolean }>({ html: "", loading: false })
  const [busy, setBusy] = useState<null | "draft" | "published">(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => {
      const next = { ...current, ...patch }
      if (patch.title !== undefined && !slugTouched) next.slug = slugify(patch.title)
      return next
    })

  async function save(nextStatus: "draft" | "published") {
    setBusy(nextStatus)
    setFields({})
    try {
      const body = { ...draft, slug: draft.slug || undefined, status: nextStatus }
      if (article) await api.patch(`/api/app/help-center/articles/${article.id}`, body)
      const created = article ? null : await api.post<{ id: string }>("/api/app/help-center/articles", body)
      setSaved(draft)
      const wasPublished = status === "published"
      setStatus(nextStatus)
      toast(nextStatus === "draft" ? (wasPublished ? "Unpublished. Only your team can see it now." : "Draft saved") : wasPublished ? "Changes published" : "Published")
      if (created) router.replace(`/help-center/articles/${created.id}`)
      else router.refresh()
    } catch (error) {
      const apiFields = (error as { fields?: Record<string, string> }).fields
      if (apiFields) setFields(apiFields)
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setBusy(null)
    }
  }

  // Ctrl/Cmd+S saves without changing whether the article is live.
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        void saveRef.current(status)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [status])

  async function showPreview() {
    setMode("preview")
    setPreview((current) => ({ ...current, loading: true }))
    try {
      const rendered = await api.post<{ html: string }>("/api/app/help-center/preview", { body: draft.body })
      setPreview({ html: rendered.html, loading: false })
    } catch (error) {
      setPreview({ html: "", loading: false })
      toast(errorMessage(error), { tone: "error" })
    }
  }

  /** Wraps the selection (or a placeholder) in Markdown, keeping it selected. */
  function wrap(before: string, after = before, placeholder = "text") {
    const element = textarea.current
    if (!element) return
    const { selectionStart: start, selectionEnd: end, value } = element
    const selected = value.slice(start, end) || placeholder
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`
    update({ body: next })
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }

  /** Adds a prefix to every selected line (lists, headings, quotes). */
  function prefixLines(prefix: (index: number) => string) {
    const element = textarea.current
    if (!element) return
    const { selectionStart, selectionEnd, value } = element
    const start = value.lastIndexOf("\n", selectionStart - 1) + 1
    const endBreak = value.indexOf("\n", selectionEnd)
    const end = endBreak === -1 ? value.length : endBreak
    const lines = value.slice(start, end).split("\n")
    const replaced = lines.map((line, index) => `${prefix(index)}${line.replace(/^(#{1,6}\s|>\s|[-*]\s|\d+\.\s)/, "")}`).join("\n")
    update({ body: `${value.slice(0, start)}${replaced}${value.slice(end)}` })
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(start, start + replaced.length)
    })
  }

  function insertAtCursor(text: string) {
    const element = textarea.current
    const value = draft.body
    const at = element ? element.selectionStart : value.length
    const before = value.slice(0, at)
    const spacer = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : ""
    update({ body: `${before}${spacer}${text}\n${value.slice(at)}` })
  }

  async function uploadImage(file: File) {
    if (!file.type.startsWith("image/")) {
      toast("Choose an image (PNG, JPG, GIF or WebP).", { tone: "error" })
      return
    }
    setUploading(true)
    try {
      const form = new FormData()
      form.set("file", file)
      form.set("kind", "article")
      const uploaded = await api.post<AttachmentDTO>("/api/app/files", form)
      const alt = file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ")
      insertAtCursor(`![${alt}](${uploaded.url})`)
    } catch (error) {
      toast(errorMessage(error), { tone: "error" })
    } finally {
      setUploading(false)
    }
  }

  const votes = (article?.helpfulYes ?? 0) + (article?.helpfulNo ?? 0)

  return (
    <main className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-desk-line)_transparent] [scrollbar-width:thin]">
      <div className="mx-auto w-full max-w-[1200px] px-3 pt-5 pb-10 sm:px-5 lg:px-[30px]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Link href="/help-center" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-desk-ink-3 hover:text-desk-ink">
              <IconArrowLeft className="size-4" /> All articles
            </Link>
            <div className="mt-1 flex items-center gap-2.5">
              <h1 className="text-[22px] font-bold tracking-[-0.015em] text-desk-ink">{article ? "Edit article" : "New article"}</h1>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[12px] font-medium",
                  status === "published" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-desk-subtle text-desk-ink-2"
                )}
              >
                {status === "published" ? "Published" : "Draft"}
              </span>
              {dirty ? <span className="text-[12.5px] text-desk-ink-3">Unsaved changes</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {article && status === "published" ? (
              <a href={`${articlesUrl}/${saved.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-medium text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink">
                View <IconExternalLink className="size-4" />
              </a>
            ) : null}
            {status === "published" ? (
              <Button type="button" variant="outline" className="h-10 rounded-[10px]" disabled={Boolean(busy)} onClick={() => void save("draft")}>
                {busy === "draft" ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Unpublish
              </Button>
            ) : (
              <Button type="button" variant="outline" className="h-10 rounded-[10px]" disabled={Boolean(busy)} onClick={() => void save("draft")}>
                {busy === "draft" ? <IconLoader2 className="size-4 animate-spin" /> : null}
                Save draft
              </Button>
            )}
            <Button type="button" className={cn("h-10 rounded-[10px] px-4", primaryButton)} disabled={Boolean(busy) || (status === "published" && !dirty)} onClick={() => void save("published")}>
              {busy === "published" ? <IconLoader2 className="size-4 animate-spin" /> : null}
              {status === "published" ? "Publish changes" : "Publish"}
            </Button>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
          <section className="min-w-0 rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
            <div className="border-b border-desk-line px-5 pt-4 pb-3">
              <input
                value={draft.title}
                onChange={(event) => update({ title: event.target.value })}
                placeholder="Article title"
                aria-label="Title"
                aria-invalid={Boolean(fields.title)}
                maxLength={160}
                className="w-full bg-transparent text-[24px] leading-tight font-bold tracking-[-0.015em] text-desk-ink outline-none placeholder:text-desk-ink-4"
              />
              {fields.title ? <p className="mt-1 text-[12px] text-red-600 dark:text-red-400">{fields.title}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-1 border-b border-desk-line px-3 py-1.5">
              <div role="tablist" aria-label="Editor mode" className="mr-2 flex gap-0.5 rounded-[9px] bg-desk-subtle p-0.5">
                {(["write", "preview"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={mode === value}
                    onClick={() => (value === "preview" ? void showPreview() : setMode("write"))}
                    className={cn("rounded-[7px] px-3 py-1 text-[13px] font-medium capitalize", mode === value ? "bg-desk-surface text-desk-ink shadow-sm" : "text-desk-ink-3 hover:text-desk-ink")}
                  >
                    {value}
                  </button>
                ))}
              </div>
              {mode === "write" ? (
                <>
                  <button type="button" className={toolButton} title="Heading" aria-label="Heading" onClick={() => prefixLines(() => "## ")}>
                    <IconH2 className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Subheading" aria-label="Subheading" onClick={() => prefixLines(() => "### ")}>
                    <IconH3 className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Bold" aria-label="Bold" onClick={() => wrap("**")}>
                    <IconBold className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Italic" aria-label="Italic" onClick={() => wrap("_")}>
                    <IconItalic className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Link" aria-label="Link" onClick={() => wrap("[", "](https://)", "link text")}>
                    <IconLink className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Bulleted list" aria-label="Bulleted list" onClick={() => prefixLines(() => "- ")}>
                    <IconList className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Numbered list" aria-label="Numbered list" onClick={() => prefixLines((index) => `${index + 1}. `)}>
                    <IconListNumbers className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Quote or tip" aria-label="Quote" onClick={() => prefixLines(() => "> ")}>
                    <IconQuote className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Code" aria-label="Code" onClick={() => wrap("`")}>
                    <IconCode className="size-4" />
                  </button>
                  <button type="button" className={toolButton} title="Add an image" aria-label="Add an image" disabled={uploading} onClick={() => fileInput.current?.click()}>
                    {uploading ? <IconLoader2 className="size-4 animate-spin" /> : <IconPhoto className="size-4" />}
                  </button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ""
                      if (file) void uploadImage(file)
                    }}
                  />
                  <span className="ml-auto hidden text-[12px] text-desk-ink-4 sm:inline">Markdown works too</span>
                </>
              ) : null}
            </div>
            {mode === "write" ? (
              <textarea
                ref={textarea}
                value={draft.body}
                onChange={(event) => update({ body: event.target.value })}
                onPaste={(event) => {
                  const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"))
                  if (file) {
                    event.preventDefault()
                    void uploadImage(file)
                  }
                }}
                aria-label="Article"
                aria-invalid={Boolean(fields.body)}
                placeholder={"Write the answer the way you'd explain it to a customer.\n\n## Use headings for each step\n\n- Lists for things to check\n- **Bold** for buttons and menu names"}
                className="block min-h-[520px] w-full resize-y bg-transparent px-5 py-4 font-mono text-[14px] leading-[1.7] text-desk-ink outline-none placeholder:text-desk-ink-4"
              />
            ) : preview.loading ? (
              <div className="flex min-h-[520px] items-center justify-center text-desk-ink-3">
                <IconLoader2 className="size-5 animate-spin" />
              </div>
            ) : (
              <div className="min-h-[520px] px-6 py-5">
                {draft.body.trim() ? (
                  <>
                    <h1 className="mb-4 text-[26px] leading-tight font-bold tracking-[-0.015em] text-desk-ink">{draft.title || "Untitled"}</h1>
                    <div className="article-body in-desk" dangerouslySetInnerHTML={{ __html: preview.html }} />
                  </>
                ) : (
                  <p className="text-[14px] text-desk-ink-3">Nothing to preview yet.</p>
                )}
              </div>
            )}
            {fields.body ? <p className="px-5 pb-3 text-[12px] text-red-600 dark:text-red-400">{fields.body}</p> : null}
          </section>

          <aside className="space-y-4">
            <section className="space-y-4 rounded-xl border border-desk-line bg-desk-surface p-4 shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
              <Field label="Category" error={fields.categoryId}>
                <select className={inputClass} value={draft.categoryId ?? ""} onChange={(event) => update({ categoryId: event.target.value || null })}>
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Address" error={fields.slug} hint={<span className="break-words">…/articles/{draft.slug || "…"}</span>}>
                <input
                  className={cn(inputClass, "font-mono text-[13px]")}
                  value={draft.slug}
                  onChange={(event) => {
                    setSlugTouched(true)
                    update({ slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })
                  }}
                  placeholder="how-to-return-an-order"
                />
              </Field>
              <Field label="Summary" optional hint="Shown in search results. We use the first lines if you leave it empty.">
                <textarea className={textareaClass} rows={3} maxLength={300} value={draft.excerpt} onChange={(event) => update({ excerpt: event.target.value })} />
              </Field>
            </section>
            {article ? (
              <section className="space-y-2 rounded-xl border border-desk-line bg-desk-surface p-4 text-[13px] text-desk-ink-2 shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
                <p>
                  <span className="font-semibold text-desk-ink tabular-nums">{article.views.toLocaleString()}</span> {article.views === 1 ? "view" : "views"}
                </p>
                <p>
                  {votes ? (
                    <>
                      <span className="font-semibold text-desk-ink tabular-nums">{Math.round((article.helpfulYes / votes) * 100)}%</span> found it helpful ({votes} {votes === 1 ? "vote" : "votes"})
                    </>
                  ) : (
                    "No votes yet on whether it helped"
                  )}
                </p>
                <p className="text-desk-ink-3">Last saved {now ? formatRelative(article.updatedAt, now) : ""}</p>
                <div className="pt-2">
                  <ConfirmButton
                    label="Delete article"
                    title="Delete this article?"
                    description="Links to it will stop working. If it's only out of date, unpublish it instead."
                    onConfirm={async () => {
                      try {
                        await api.delete(`/api/app/help-center/articles/${article.id}`)
                        setSaved(draft)
                        toast("Article deleted")
                        router.push("/help-center")
                        router.refresh()
                      } catch (error) {
                        toast(errorMessage(error), { tone: "error" })
                      }
                    }}
                  />
                </div>
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </main>
  )
}
