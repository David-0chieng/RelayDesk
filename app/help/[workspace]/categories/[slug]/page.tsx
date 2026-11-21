import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ArticleLinkRow, Breadcrumbs, SearchForm } from "@/components/help/help-parts"
import { requireHelpCenter } from "@/lib/server/help-access"
import { helpCategory } from "@/lib/server/services/help-center"

type Props = { params: Promise<{ workspace: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { workspace, slug } = await params
  const center = await requireHelpCenter(workspace)
  const found = await helpCategory(center.workspaceId, slug)
  return { title: { absolute: found ? `${found.category.name} · ${center.name}` : center.name }, description: found?.category.description || undefined }
}

export default async function CategoryPage({ params }: Props) {
  const { workspace, slug } = await params
  const center = await requireHelpCenter(workspace)
  const found = await helpCategory(center.workspaceId, slug)
  if (!found || !found.articles.length) notFound()
  const base = `/help/${center.slug}`
  return (
    <div className="mx-auto max-w-[820px] px-5 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Breadcrumbs items={[{ label: center.title, href: base }, { label: found.category.name }]} />
        <div className="w-full sm:w-[280px]">
          <SearchForm slug={center.slug} />
        </div>
      </div>
      <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em]">{found.category.name}</h1>
      {found.category.description ? <p className="mt-2 text-[16px] leading-relaxed text-[#5b6478]">{found.category.description}</p> : null}
      <p className="mt-1 text-[13.5px] text-[#8a91a3]">
        {found.articles.length} {found.articles.length === 1 ? "article" : "articles"}
      </p>
      <div className="mt-6 divide-y divide-[#eef0f4] overflow-hidden rounded-2xl border border-[#e6e8ee] bg-white">
        {found.articles.map((article) => (
          <ArticleLinkRow key={article.slug} href={`${base}/articles/${article.slug}`} title={article.title} excerpt={article.excerpt} />
        ))}
      </div>
    </div>
  )
}
