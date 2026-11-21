import type { Metadata } from "next"
import Link from "next/link"

import { signOut } from "@/app/(auth)/actions"
import { AuthHeading } from "@/components/auth/auth-form"
import { AcceptInviteForm } from "@/components/auth/forms"
import { findUserByEmail, findValidInvite, normalizeEmail } from "@/lib/server/auth/accounts"
import { getSession } from "@/lib/server/auth/session"

export const metadata: Metadata = { title: "Join your team" }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invite = await findValidInvite(token)

  if (!invite) {
    return (
      <>
        <AuthHeading title="This invite isn't valid anymore" description="It may have expired, been used already, or been revoked. Ask your workspace admin to send a new one." />
        <Link href="/login" className="text-sm font-medium text-gray-950 underline underline-offset-4 dark:text-white">
          Go to sign in
        </Link>
      </>
    )
  }

  const session = await getSession()
  const signedInAsSomeoneElse = session && normalizeEmail(session.user.email) !== normalizeEmail(invite.email)
  if (signedInAsSomeoneElse) {
    return (
      <>
        <AuthHeading
          title={`Join ${invite.workspaceName}`}
          description={`This invite is for ${invite.email}, but you're signed in as ${session.user.email}. Sign out first, then open the invite link again.`}
        />
        <form action={signOut}>
          <button className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-gray-300 bg-white text-[15px] font-medium hover:bg-gray-50 dark:border-white/15 dark:bg-white/5">
            Sign out
          </button>
        </form>
      </>
    )
  }

  const mode = session ? "signed-in" : (await findUserByEmail(invite.email)) ? "existing" : "new"
  return (
    <>
      <AuthHeading
        title={`Join ${invite.workspaceName}`}
        description={
          mode === "new"
            ? `You've been invited as ${invite.role === "admin" ? "an admin" : "an agent"}. Set up your account to start answering conversations.`
            : `You've been invited as ${invite.role === "admin" ? "an admin" : "an agent"}.`
        }
      />
      <AcceptInviteForm token={token} email={invite.email} mode={mode} />
    </>
  )
}
