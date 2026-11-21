import type { Metadata } from "next"
import Link from "next/link"
import Script from "next/script"

import { ChatButton } from "@/components/help/help-client"
import { helpCenterAccess } from "@/lib/server/help-access"

/** Dark or white text, whichever reads better on the accent colour. */
function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#1f1300" : "#ffffff"
}

export async function generateMetadata({ params }: { params: Promise<{ workspace: string }> }): Promise<Metadata> {
  const center = await helpCenterAccess((await params).workspace)
  // Anyone trying the demo can publish articles here, so keep it out of search results.
  return center?.demo ? { robots: { index: false, follow: false } } : {}
}

export default async function HelpLayout({ children, params }: { children: React.ReactNode; params: Promise<{ workspace: string }> }) {
  // The page answers with a 404 when the help center isn't available; the layout just steps aside.
  const center = await helpCenterAccess((await params).workspace)
  if (!center) return children
  const style = {
    "--hc-accent": center.accentColor,
    "--hc-on-accent": textOn(center.accentColor),
    "--article-accent": center.accentColor,
  } as React.CSSProperties
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f8fa] text-[#1f2433] [color-scheme:light]" style={style}>
      {center.preview ? (
        <div className="bg-[#1f2433] px-4 py-2 text-center text-[13px] text-white">Preview: your help center is turned off, so only your team can see it.</div>
      ) : null}
      <header className="border-b border-[#e6e8ee] bg-white">
        <div className="mx-auto flex h-16 max-w-[1080px] items-center justify-between gap-4 px-5">
          <Link href={`/help/${center.slug}`} className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--hc-accent)] text-[14px] font-bold text-[var(--hc-on-accent)]">
              {center.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="truncate text-[16px] font-semibold">{center.name}</span>
            <span className="hidden text-[15px] text-[#8a91a3] sm:inline">{center.title}</span>
          </Link>
          {center.widgetToken ? (
            <ChatButton className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#dfe2ea] px-3.5 text-[14px] font-medium text-[#2a3142] hover:bg-[#f7f8fa]">Contact us</ChatButton>
          ) : null}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[#e6e8ee] bg-white">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-2 px-5 py-6 text-[13px] text-[#8a91a3]">
          <span>
            © {new Date().getFullYear()} {center.name}
          </span>
          <span>Powered by RelayDesk</span>
        </div>
      </footer>
      {center.widgetToken ? <Script src="/widget.js" data-relaydesk={center.widgetToken} strategy="afterInteractive" /> : null}
    </div>
  )
}
