"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import {
  IconArrowDown,
  IconArrowUp,
  IconDots,
  IconExternalLink,
  IconPencil,
  IconPlus,
  IconSearch,
  IconSettings,
  IconTrash,
} from "@tabler/icons-react"

import { api } from "@/lib/client/api"
import { formatRelative } from "@/lib/client/format"
import { useNow } from "@/components/desk/parts"
import { CopyField, EmptyState, Field, inputClass, primaryButton, textareaClass, Toggle, useAction } from "@/components/desk/settings/ui"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export interface HelpArticleRow {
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
}

export interface HelpCategoryRow {
  id: string
  name: string
  slug: string
  description: string
  articles: number
  published: number
}

export interface HelpSettings {
  enabled: boolean
  title: string
  intro: string
  accentColor: string
}

type Filter = { kind: "all" } | { kind: "status"; status: "published" | "draft" } | { kind: "category"; id: string | null }

const sameFilter = (a: Filter, b: Filter) =>
  a.kind === b.kind && (a.kind !== "status" || a.status === (b as typeof a).status) && (a.kind !== "category" || a.id === (b as typeof a).id)

const helpfulShare = (article: HelpArticleRow) => {
  const votes = article.helpfulYes + article.helpfulNo
  return votes ? `${Math.round((article.helpfulYes / votes) * 100)}%` : "—"
}

export function HelpCenterAdmin({ articles, categories, settings, publicUrl }: { articles: HelpArticleRow[]; categories: HelpCategoryRow[]; settings: HelpSettings; publicUrl: string }) {
  const action = useAction()
  const now = useNow()
  const [filter, setFilter] = useState<Filter>({ kind: "all" })
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<{ id: string | null; name: string; description: string } | null>(null)
  const [deleting, setDeleting] = useState<HelpCategoryRow | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const categoryName = useMemo(() => new Map(categories.map((category) => [category.id, category.name])), [categories])
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return articles.filter((article) => {
      if (filter.kind === "status" && article.status !== filter.status) return false
      if (filter.kind === "category" && article.categoryId !== filter.id) return false
      return !needle || article.title.toLowerCase().includes(needle)
    })
  }, [articles, filter, q])
  const counts = {
    all: articles.length,
    published: articles.filter((article) => article.status === "published").length,
    draft: articles.filter((article) => article.status === "draft").length,
    uncategorized: articles.filter((article) => !article.categoryId).length,
  }
  const navItem = (candidate: Filter, label: string, count: number) => (
    <button
      type="button"
      onClick={() => setFilter(candidate)}
      aria-pressed={sameFilter(candidate, filter)}
      className={cn(
        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13.5px] transition-colors",
        sameFilter(candidate, filter) ? "bg-brand-100 font-semibold text-desk-ink dark:bg-brand-400/15" : "text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink"
      )}
    >
      <span className="truncate">{label}</span>
      <span className="text-[12px] font-normal text-desk-ink-3 tabular-nums">{count}</span>
    </button>
  )

  return (
    <div className="space-y-5">
      {!settings.enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f3d98b] bg-[#fff8e6] px-5 py-3.5 dark:border-brand-400/30 dark:bg-brand-400/10">
          <p className="text-[13.5px] text-[#5c4510] dark:text-[#f3e3c3]">
            <span className="font-semibold">Your help center is off.</span> Only your team can open it until you turn it on.
          </p>
          <Button
            type="button"
            disabled={action.pending}
            className={cn("h-9 rounded-[10px] px-3.5", primaryButton)}
            onClick={() => void action.run(() => api.patch("/api/app/workspace", { settings: { helpCenter: { ...settings, enabled: true } } }), { success: "Your help center is live" })}
          >
            Turn it on
          </Button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-[0.06em] text-desk-ink-3 uppercase">Articles</p>
            {navItem({ kind: "all" }, "All articles", counts.all)}
            {navItem({ kind: "status", status: "published" }, "Published", counts.published)}
            {navItem({ kind: "status", status: "draft" }, "Drafts", counts.draft)}
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center justify-between px-2.5 pb-1">
              <p className="text-[11px] font-semibold tracking-[0.06em] text-desk-ink-3 uppercase">Categories</p>
              <button type="button" aria-label="New category" title="New category" onClick={() => setEditing({ id: null, name: "", description: "" })} className="rounded p-0.5 text-desk-ink-3 hover:bg-desk-subtle hover:text-desk-ink">
                <IconPlus className="size-4" />
              </button>
            </div>
            {categories.map((category, index) => (
              <div key={category.id} className="group flex items-center gap-1">
                <div className="min-w-0 flex-1">{navItem({ kind: "category", id: category.id }, category.name, category.articles)}</div>
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={`${category.name} options`} className="rounded p-1 text-desk-ink-3 opacity-60 group-hover:opacity-100 hover:bg-desk-subtle hover:text-desk-ink">
                    <IconDots className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => setEditing({ id: category.id, name: category.name, description: category.description })}>
                      <IconPencil /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={index === 0} onClick={() => void action.run(() => api.patch(`/api/app/help-center/categories/${category.id}`, { move: "up" }))}>
                      <IconArrowUp /> Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={index === categories.length - 1} onClick={() => void action.run(() => api.patch(`/api/app/help-center/categories/${category.id}`, { move: "down" }))}>
                      <IconArrowDown /> Move down
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(category)}>
                      <IconTrash /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {counts.uncategorized && categories.length ? navItem({ kind: "category", id: null }, "No category", counts.uncategorized) : null}
            {!categories.length ? <p className="px-2.5 py-1 text-[12.5px] leading-relaxed text-desk-ink-3">Group articles by topic, like “Orders” or “Returns”.</p> : null}
          </div>
          <button type="button" onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] text-desk-ink-2 hover:bg-desk-subtle hover:text-desk-ink">
            <IconSettings className="size-4" /> Help center settings
          </button>
        </aside>

        <section className="min-w-0 rounded-xl border border-desk-line bg-desk-surface shadow-[0_1px_2px_rgb(16_24_40/0.04)]">
          <div className="flex items-center gap-2 border-b border-desk-line px-4 py-2.5">
            <IconSearch className="size-4 shrink-0 text-desk-ink-3" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Find an article"
              aria-label="Find an article"
              className="h-8 min-w-0 flex-1 bg-transparent text-[14px] text-desk-ink outline-none placeholder:text-desk-ink-4"
            />
          </div>
          {shown.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-desk-line text-[12px] text-desk-ink-3">
                    <th className="px-4 py-2.5 font-medium">Title</th>
                    <th className="px-3 py-2.5 font-medium">Category</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 text-right font-medium">Views</th>
                    <th className="px-3 py-2.5 text-right font-medium" title="Share of readers who said the article helped">
                      Helpful
                    </th>
                    <th className="px-4 py-2.5 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-line">
                  {shown.map((article) => (
                    <tr key={article.id} className="hover:bg-desk-subtle/60">
                      <td className="max-w-[340px] px-4 py-3">
                        <Link href={`/help-center/articles/${article.id}`} className="block truncate font-medium text-desk-ink hover:underline">
                          {article.title}
                        </Link>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-desk-ink-2">{article.categoryId ? categoryName.get(article.categoryId) : <span className="text-desk-ink-4">—</span>}</td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium",
                            article.status === "published" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300" : "bg-desk-subtle text-desk-ink-2"
                          )}
                        >
                          {article.status === "published" ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-desk-ink-2 tabular-nums">{article.views.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right text-desk-ink-2 tabular-nums">{helpfulShare(article)}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-desk-ink-3">
                        {now ? formatRelative(article.updatedAt, now) : ""}
                        {article.author ? ` · ${article.author.split(" ")[0]}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              {articles.length ? (
                <EmptyState title="Nothing here" body="No articles match. Try another filter or search." />
              ) : (
                <EmptyState
                  title="Write your first article"
                  body="Start with the questions you answer most: delivery times, returns, how to reset a password. Every article you publish saves someone a conversation."
                  action={
                    <Link href="/help-center/articles/new" className={cn("inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-[13.5px] font-medium", primaryButton)}>
                      <IconPlus className="size-4" /> New article
                    </Link>
                  }
                />
              )}
            </div>
          )}
        </section>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{editing?.id ? "Rename category" : "New category"}</DialogTitle>
          </DialogHeader>
          {editing ? (
            <form
              id="category-form"
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault()
                const body = { name: editing.name, description: editing.description }
                const saved = await action.run(() => (editing.id ? api.patch(`/api/app/help-center/categories/${editing.id}`, body) : api.post("/api/app/help-center/categories", body)), {
                  success: editing.id ? "Category saved" : "Category added",
                })
                if (saved) setEditing(null)
              }}
            >
              <Field label="Name" error={action.fields.name}>
                <input className={inputClass} required autoFocus value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} placeholder="Orders and delivery" />
              </Field>
              <Field label="Description" optional hint="Shown under the name on your help center.">
                <textarea className={textareaClass} rows={2} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} placeholder="Tracking, delivery times and shipping costs" />
              </Field>
            </form>
          ) : null}
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button variant="outline" type="button" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" disabled={action.pending} className={primaryButton}>
              {editing?.id ? "Save" : "Add category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="gap-4 p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Delete “{deleting?.name}”?</DialogTitle>
            <DialogDescription>
              {deleting?.articles ? `Its ${deleting.articles === 1 ? "article stays" : `${deleting.articles} articles stay`}, just without a category.` : "It has no articles."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="-mx-5 -mb-5 p-4">
            <Button variant="outline" type="button" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={action.pending}
              onClick={async () => {
                if (!deleting) return
                await action.run(() => api.delete(`/api/app/help-center/categories/${deleting.id}`), { success: "Category deleted" })
                setFilter({ kind: "all" })
                setDeleting(null)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HelpSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} publicUrl={publicUrl} />
    </div>
  )
}

function HelpSettingsDialog({ open, onClose, settings, publicUrl }: { open: boolean; onClose: () => void; settings: HelpSettings; publicUrl: string }) {
  const action = useAction()
  const [form, setForm] = useState(settings)
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) setForm(settings)
        else onClose()
      }}
    >
      <DialogContent className="gap-4 p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Help center settings</DialogTitle>
          <DialogDescription>How your help center looks to customers.</DialogDescription>
        </DialogHeader>
        <form
          id="help-settings"
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault()
            const saved = await action.run(() => api.patch("/api/app/workspace", { settings: { helpCenter: form } }), { success: "Settings saved" })
            if (saved) onClose()
          }}
        >
          <Toggle checked={form.enabled} onChange={(enabled) => setForm({ ...form, enabled })} label="Help center is on" hint="When it's off, only your team can open it." />
          <Field label="Title">
            <input className={inputClass} required maxLength={80} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </Field>
          <Field label="Welcome line" optional>
            <input className={inputClass} maxLength={300} value={form.intro} onChange={(event) => setForm({ ...form, intro: event.target.value })} placeholder="Answers to common questions." />
          </Field>
          <Field label="Accent colour" hint="Used for the header, buttons and links.">
            <div className="flex items-center gap-2">
              <input type="color" value={form.accentColor} onChange={(event) => setForm({ ...form, accentColor: event.target.value })} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-desk-line bg-desk-surface p-1" aria-label="Pick accent colour" />
              <input className={cn(inputClass, "font-mono")} value={form.accentColor} pattern="#[0-9a-fA-F]{6}" onChange={(event) => setForm({ ...form, accentColor: event.target.value })} aria-label="Accent colour" />
            </div>
          </Field>
          <CopyField label="Address" value={publicUrl} />
        </form>
        <DialogFooter className="-mx-5 -mb-5 p-4">
          <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="mr-auto inline-flex items-center gap-1.5 self-center text-[13px] font-medium text-desk-ink-2 hover:text-desk-ink">
            Open <IconExternalLink className="size-3.5" />
          </a>
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="help-settings" disabled={action.pending} className={primaryButton}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
