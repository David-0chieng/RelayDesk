import type { Metadata } from "next"
import Link from "next/link"

import { AuthHeading } from "@/components/auth/auth-form"
import { ForgotPasswordForm } from "@/components/auth/forms"

export const metadata: Metadata = { title: "Reset your password" }

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password" description="Enter the email you sign in with and we'll send you a link to choose a new password." />
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-gray-600 dark:text-gray-400">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-gray-950 underline underline-offset-4 dark:text-white">
          Back to sign in
        </Link>
      </p>
    </>
  )
}
