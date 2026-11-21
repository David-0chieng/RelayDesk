"use client"

import { useQuery } from "@tanstack/react-query"
import { useDeferredValue, useState } from "react"
import { IconBook2, IconLoader2, IconSearch } from "@tabler/icons-react"

import { api, query } from "@/lib/client/api"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

interface ArticleOption {
  id: string
  title: string
  url: string
}

/** Finds a published help center article and drops its link into the reply. */
export function ArticlePicker({ className, onPick }: { className: string; onPick: (article: ArticleOption) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const search = useDeferredValue(q.trim())
  const results = useQuery({
    queryKey: ["help-articles", search],
    queryFn: () => api.get<ArticleOption[]>(`/api/app/help-center/articles${query({ status: "published", q: search, limit: 8 })}`),
    enabled: open,
    staleTime: 30_000,
  })
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={className} aria-label="Link a help article" title="Link a help article">
        <IconBook2 stroke={1.75} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-80 gap-0 p-0">
        <div className="flex items-center gap-2 border-b border-desk-line px-3 py-2">
          <IconSearch className="size-4 shrink-0 text-desk-ink-3" />
          <input
            autoFocus
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search help articles"
            aria-label="Search help articles"
            className="h-7 min-w-0 flex-1 bg-transparent text-[13.5px] text-desk-ink outline-none placeholder:text-desk-ink-4"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {results.isPending ? (
            <div className="flex justify-center py-5 text-desk-ink-3">
              <IconLoader2 className="size-4 animate-spin" />
            </div>
          ) : results.data?.length ? (
            results.data.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => {
                  onPick(article)
                  setOpen(false)
                  setQ("")
                }}
                className="block w-full truncate rounded-md px-2.5 py-2 text-left text-[13.5px] text-desk-ink hover:bg-desk-subtle"
              >
                {article.title}
              </button>
            ))
          ) : (
            <p className="px-2.5 py-4 text-center text-[13px] text-desk-ink-3">{search ? "No published articles match." : "No published articles yet."}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
