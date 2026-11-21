import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = { title: "Page not found", robots: { index: false } }

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f7f8fa] px-6 text-center text-[#1f2433]">
      <p className="text-[13px] font-semibold tracking-[0.08em] text-[#cf8e50] uppercase">404</p>
      <h1 className="mt-2 text-[26px] font-bold tracking-[-0.02em]">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-[420px] text-[15px] leading-relaxed text-[#5b6478]">The link may be old, or the page has moved. Check the address, or head back to the start.</p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-[#f2a428] px-4 text-[14px] font-semibold text-[#1a1202] hover:bg-[#f2bd5e]">
        Go to the homepage
      </Link>
    </main>
  )
}
