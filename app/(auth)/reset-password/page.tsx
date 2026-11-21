import type { Metadata } from "next"
import Link from "next/link"

import { AuthHeading } from "@/components/auth/auth-form"
import { ResetPasswordForm } from "@/components/auth/forms"
import { findValidReset } from "@/lib/server/auth/accounts"

export const metadata: Metadata = { title: "Choose a new password" }

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await searchParams
  const reset = typeof token === "string" && token ? await findValidReset(token) : null

  if (!reset || typeof token !== "string") {
    return (
      <>
        <AuthHeading title="This link has expired" description="Reset links work once and only for an hour. Ask for a new one and use it straight away." />
        <Link
          href="/forgot-password"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#f2a428] text-[15px] font-semibold text-[#1a1202] hover:bg-[#f4b347]"
        >
          Send me a new link
        </Link>
      </>
    )
  }

  return (
    <>
      <AuthHeading title="Choose a new password" description={`For ${reset.email}. You'll be signed out on your other devices.`} />
      <ResetPasswordForm token={token} />
    </>
  )
}
