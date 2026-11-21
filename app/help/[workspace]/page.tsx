import type { Metadata } from "next"
import Link from "next/link"
import { IconArrowRight } from "@tabler/icons-react"

import { ChatButton } from "@/components/help/help-client"
import { ArticleLinkRow, SearchForm } from "@/components/help/help-parts"
import { requireHelpCenter } from "@/lib/server/help-access"
import { helpHome } from "@/lib/server/services/help-center"

type Props = { params: Promise<{ workspace: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const center = await requireHelpCenter((await params).workspace)
  return { title: { absolute: `${center.title} · ${center.name}` }, description: center.intro }
}

export default async function HelpHome({ params }: Props) {
  const center = await requireHelpCenter((await params).workspace)
  const home = await helpHome(center.workspaceId)
  const base = `/help/${center.slug}`
  return (
    <>
      <section className="border-b border-[#e6e8ee] bg-[color-mix(in_srgb,var(--hc-accent)_12%,white)]">
        <div className="mx-auto max-w-[720px] px-5 py-14 text-center sm:py-20">
          <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em] sm:text-[38px]">How can we help?</h1>
          {center.intro ? <p className="mx-auto mt-3 max-w-[520px] text-[16px] leading-relaxed text-[#4a5368]">{center.intro}</p> : null}
          <div className="mt-8 text-left">
            <SearchForm slug={center.slug} large />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1080px] space-y-12 px-5 py-12">
        {home.total === 0 ? (
          <div className="mx-auto max-w-[520px] rounded-2xl border border-[#e6e8ee] bg-white px-6 py-10 text-center">
            <h2 className="text-[18px] font-semibold">Nothing here yet</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-[#5b6478]">We&apos;re still writing our first articles. In the meantime, the team is happy to help.</p>
            {center.widgetToken ? (
              <ChatButton className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--hc-accent)] px-4 text-[14px] font-semibold text-[var(--hc-on-accent)] hover:opacity-90" />
            ) : null}
          </div>
        ) : null}

        {home.categories.length ? (
          <section aria-labelledby="topics">
            <h2 id="topics" className="mb-4 text-[19px] font-semibold">
              Browse by topic
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {home.categories.map((category) => (
                <div key={category.id} className="flex flex-col rounded-2xl border border-[#e6e8ee] bg-white p-5">
                  <Link href={`${base}/categories/${category.slug}`} className="group">
                    <h3 className="text-[16.5px] font-semibold group-hover:underline">{category.name}</h3>
                    {category.description ? <p className="mt-1 text-[14px] leading-relaxed text-[#5b6478]">{category.description}</p> : null}
                  </Link>
                  <ul className="mt-3 space-y-1.5 text-[14.5px]">
                    {category.top.map((article) => (
                      <li key={article.slug}>
                        <Link href={`${base}/articles/${article.slug}`} className="text-[#2a3142] hover:text-[#1f2433] hover:underline">
                          {article.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {category.published > category.top.length ? (
                    <Link href={`${base}/categories/${category.slug}`} className="mt-auto inline-flex items-center gap-1 pt-4 text-[14px] font-medium text-[#2a3142] hover:underline">
                      All {category.published} articles <IconArrowRight className="size-4" />
                    </Link>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {home.popular.length ? (
          <section aria-labelledby="popular">
            <h2 id="popular" className="mb-4 text-[19px] font-semibold">
              Popular articles
            </h2>
            <div className="divide-y divide-[#eef0f4] overflow-hidden rounded-2xl border border-[#e6e8ee] bg-white">
              {home.popular.map((article) => (
                <ArticleLinkRow key={article.slug} href={`${base}/articles/${article.slug}`} title={article.title} excerpt={article.excerpt} meta={article.categoryName ?? undefined} />
              ))}
            </div>
          </section>
        ) : null}

        {home.total > 0 && center.widgetToken ? (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e6e8ee] bg-white px-6 py-5">
            <div>
              <h2 className="text-[16.5px] font-semibold">Can&apos;t find what you&apos;re looking for?</h2>
              <p className="mt-0.5 text-[14.5px] text-[#5b6478]">Send us a message and someone from the team will get back to you.</p>
            </div>
            <ChatButton className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--hc-accent)] px-4 text-[14px] font-semibold text-[var(--hc-on-accent)] hover:opacity-90" />
          </section>
        ) : null}
      </div>
    </>
  )
}
