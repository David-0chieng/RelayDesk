import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { AuthHeading } from "@/components/auth/auth-form"
import { SignUpForm } from "@/components/auth/forms"
import { getSession } from "@/lib/server/auth/session"

export const metadata: Metadata = { title: "Create your workspace" }

export default async function SignUpPage() {
  if (await getSession()) redirect("/inbox")
  return (
    <>
      <AuthHeading
        title="Create your workspace"
        description="Start free. Connect your website chat, email, WhatsApp, Instagram and Facebook in a few minutes."
      />
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-gray-950 underline underline-offset-4 dark:text-white">
          Sign in
        </Link>
      </p>
    </>
  )
}
