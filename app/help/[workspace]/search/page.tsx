import type { Metadata } from "next"

import { ChatButton } from "@/components/help/help-client"
import { ArticleLinkRow, Breadcrumbs, Highlight, SearchForm } from "@/components/help/help-parts"
import { requireHelpCenter } from "@/lib/server/help-access"
import { searchHelp } from "@/lib/server/services/help-center"

type Props = { params: Promise<{ workspace: string }>; searchParams: Promise<{ q?: string | string[] }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const center = await requireHelpCenter((await params).workspace)
  return { title: { absolute: `Search · ${center.name}` }, robots: { index: false } }
}

export default async function SearchPage({ params, searchParams }: Props) {
  const center = await requireHelpCenter((await params).workspace)
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 200) ?? ""
  const hits = q ? await searchHelp(center.workspaceId, q) : []
  const base = `/help/${center.slug}`
  return (
    <div className="mx-auto max-w-[820px] px-5 py-10">
      <Breadcrumbs items={[{ label: center.title, href: base }, { label: "Search" }]} />
      <div className="mt-6">
        <SearchForm slug={center.slug} defaultValue={q} large />
      </div>
      {q ? (
        <p className="mt-6 text-[14.5px] text-[#5b6478]" aria-live="polite">
          {hits.length ? `${hits.length} ${hits.length === 1 ? "result" : "results"} for “${q}”` : `No results for “${q}”`}
        </p>
      ) : null}
      {hits.length ? (
        <div className="mt-4 divide-y divide-[#eef0f4] overflow-hidden rounded-2xl border border-[#e6e8ee] bg-white">
          {hits.map((hit) => (
            <ArticleLinkRow key={hit.slug} href={`${base}/articles/${hit.slug}`} title={hit.title} excerpt={<Highlight text={hit.snippet} terms={hit.terms} />} meta={hit.categoryName ?? undefined} />
          ))}
        </div>
      ) : q ? (
        <div className="mt-4 rounded-2xl border border-[#e6e8ee] bg-white px-6 py-8">
          <p className="text-[15px] leading-relaxed text-[#2a3142]">Try fewer or different words, or check the spelling.</p>
          {center.widgetToken ? (
            <p className="mt-4 flex flex-wrap items-center gap-3 text-[15px] text-[#5b6478]">
              Or ask us directly:
              <ChatButton className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--hc-accent)] px-3.5 text-[14px] font-semibold text-[var(--hc-on-accent)] hover:opacity-90" />
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
