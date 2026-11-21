import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ArticleFeedback, ChatButton, ViewPing } from "@/components/help/help-client"
import { Breadcrumbs, SearchForm } from "@/components/help/help-parts"
import { requireHelpCenter } from "@/lib/server/help-access"
import { excerptFrom, helpArticle } from "@/lib/server/services/help-center"

type Props = { params: Promise<{ workspace: string; slug: string }> }

const formatDate = (date: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { workspace, slug } = await params
  const center = await requireHelpCenter(workspace)
  const found = await helpArticle(center.workspaceId, slug)
  if (!found) return { title: { absolute: center.name } }
  return {
    title: { absolute: `${found.article.title} · ${center.name}` },
    description: found.article.excerpt || excerptFrom(found.article.body, 160),
  }
}

export default async function ArticlePage({ params }: Props) {
  const { workspace, slug } = await params
  const center = await requireHelpCenter(workspace)
  const found = await helpArticle(center.workspaceId, slug)
  if (!found) notFound()
  const { article, category, rendered, related } = found
  const base = `/help/${center.slug}`
  const showToc = rendered.toc.filter((entry) => entry.level === 2).length >= 3
  return (
    <div className="mx-auto max-w-[1080px] px-5 py-10">
      <ViewPing articleId={article.id} />
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Breadcrumbs items={[{ label: center.title, href: base }, ...(category ? [{ label: category.name, href: `${base}/categories/${category.slug}` }] : []), { label: article.title }]} />
        <div className="w-full sm:w-[280px]">
          <SearchForm slug={center.slug} />
        </div>
      </div>
      <div className={showToc ? "grid gap-10 lg:grid-cols-[minmax(0,1fr)_220px]" : ""}>
        <article className="min-w-0 max-w-[720px]">
          <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em]">{article.title}</h1>
          <p className="mt-2 text-[13.5px] text-[#8a91a3]">Updated {formatDate(article.updatedAt)}</p>
          <div className="article-body mt-8" dangerouslySetInnerHTML={{ __html: rendered.html }} />
          <div className="mt-12 space-y-8">
            <ArticleFeedback articleId={article.id} canChat={Boolean(center.widgetToken)} />
            {related.length ? (
              <section aria-labelledby="related">
                <h2 id="related" className="mb-3 text-[16.5px] font-semibold">
                  Related articles
                </h2>
                <ul className="space-y-2 text-[15px]">
                  {related.map((item) => (
                    <li key={item.slug}>
                      <Link href={`${base}/articles/${item.slug}`} className="text-[#2a3142] underline decoration-[var(--hc-accent)] decoration-2 underline-offset-[3px] hover:decoration-current">
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {center.widgetToken ? (
              <p className="text-[14.5px] text-[#5b6478]">
                Still stuck?{" "}
                <ChatButton className="font-medium text-[#1f2433] underline decoration-[var(--hc-accent)] decoration-2 underline-offset-[3px] hover:decoration-current">Send us a message</ChatButton> and we&apos;ll help you out.
              </p>
            ) : null}
          </div>
        </article>
        {showToc ? (
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-8">
              <p className="mb-2 text-[12px] font-semibold tracking-[0.06em] text-[#8a91a3] uppercase">On this page</p>
              <ul className="space-y-1.5 border-l border-[#e6e8ee] text-[13.5px]">
                {rendered.toc.map((entry) => (
                  <li key={entry.id} className={entry.level === 3 ? "pl-6" : "pl-3"}>
                    <a href={`#${entry.id}`} className="-ml-px block border-l-2 border-transparent pl-0 text-[#5b6478] hover:text-[#1f2433]">
                      {entry.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        ) : null}
      </div>
    </div>
  )
}
