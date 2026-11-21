import Link from "next/link"
import { IconChevronRight, IconFileText, IconSearch } from "@tabler/icons-react"

export function SearchForm({ slug, defaultValue = "", large = false }: { slug: string; defaultValue?: string; large?: boolean }) {
  return (
    <form action={`/help/${slug}/search`} role="search" className="relative">
      <IconSearch className={large ? "pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#8a91a3]" : "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#8a91a3]"} />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        required
        placeholder="Search for answers"
        aria-label="Search the help center"
        className={
          large
            ? "h-14 w-full rounded-xl border border-[#dfe2ea] bg-white pr-4 pl-12 text-[16px] text-[#1f2433] shadow-[0_2px_8px_rgba(16,24,40,0.06)] outline-none placeholder:text-[#8a91a3] focus:border-[var(--hc-accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--hc-accent)_25%,transparent)]"
            : "h-11 w-full rounded-lg border border-[#dfe2ea] bg-white pr-3 pl-9 text-[15px] text-[#1f2433] outline-none placeholder:text-[#8a91a3] focus:border-[var(--hc-accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--hc-accent)_25%,transparent)]"
        }
      />
    </form>
  )
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[13.5px] text-[#6b7385]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="flex items-center gap-1">
          {index ? <IconChevronRight className="size-3.5 text-[#b4b9c6]" /> : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-[#1f2433] hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="text-[#2a3142]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

export function ArticleLinkRow({ href, title, excerpt, meta }: { href: string; title: string; excerpt?: React.ReactNode; meta?: string }) {
  return (
    <Link href={href} className="group flex gap-3 px-5 py-4 transition-colors hover:bg-[#fafbfc]">
      <IconFileText className="mt-0.5 size-5 shrink-0 text-[#9aa1b1] group-hover:text-[var(--hc-accent)]" />
      <span className="min-w-0">
        <span className="block text-[15.5px] font-medium text-[#1f2433] group-hover:underline">{title}</span>
        {excerpt ? <span className="mt-1 line-clamp-2 block text-[14px] leading-relaxed text-[#5b6478]">{excerpt}</span> : null}
        {meta ? <span className="mt-1 block text-[12.5px] text-[#8a91a3]">{meta}</span> : null}
      </span>
    </Link>
  )
}

/** Wraps the searched words in <mark>. */
export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const stems = terms.map((term) => term.slice(0, Math.max(4, term.length - 2)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean)
  if (!stems.length) return <>{text}</>
  const pattern = new RegExp(`(${stems.join("|")})[\\p{L}\\p{N}]*`, "giu")
  const parts: React.ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0
    if (at > last) parts.push(text.slice(last, at))
    parts.push(
      <mark key={at} className="rounded-[3px] bg-[color-mix(in_srgb,var(--hc-accent)_28%,transparent)] px-0.5 text-inherit">
        {match[0]}
      </mark>
    )
    last = at + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
