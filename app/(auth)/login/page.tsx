import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { AuthHeading } from "@/components/auth/auth-form"
import { DemoAccounts } from "@/components/auth/demo-accounts"
import { SignInForm } from "@/components/auth/forms"
import { getSession } from "@/lib/server/auth/session"
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_RESET_HOURS, demoEnabled } from "@/lib/server/demo/accounts"

export const metadata: Metadata = { title: "Sign in" }

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const next = typeof params.next === "string" ? params.next : undefined
  if (await getSession()) redirect(next?.startsWith("/") && !next.startsWith("//") ? next : "/inbox")

  const notice = params.reset ? "Your password is updated. Sign in with the new one." : undefined
  return (
    <>
      <AuthHeading title="Sign in" description="Welcome back. Your team's conversations are waiting." />
      <SignInForm next={next} notice={notice} />
      {demoEnabled() && (
        <DemoAccounts
          accounts={[DEMO_ACCOUNTS.admin, DEMO_ACCOUNTS.agent].map(({ role, name, email }) => ({ role, name, email }))}
          password={DEMO_PASSWORD}
          resetHours={DEMO_RESET_HOURS}
        />
      )}
      <p className="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        New to RelayDesk?{" "}
        <Link href="/signup" className="font-medium text-gray-950 underline underline-offset-4 dark:text-white">
          Create a workspace
        </Link>
      </p>
    </>
  )
}
