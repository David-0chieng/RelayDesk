import Link from "next/link"

import { RelayDeskMark } from "@/components/relaydesk-logo"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#f6f7f9] dark:bg-[#0b0e13]">
      <header className="px-6 py-5 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-amber-400/50">
          <span className="flex size-9 items-center justify-center rounded-lg bg-[#12171E]">
            <RelayDeskMark className="size-7" />
          </span>
          <span className="text-[17px] font-semibold text-gray-900 dark:text-white">RelayDesk</span>
        </Link>
      </header>
      <main className="flex flex-1 justify-center px-4 pt-4 pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  )
}
