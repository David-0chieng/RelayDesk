import type { Metadata } from "next"
import { Suspense } from "react"

import { CustomersWorkspace } from "@/components/desk/customers/customers-workspace"

export const metadata: Metadata = { title: "Customers" }

export default function CustomersPage() {
  return (
    <Suspense>
      <CustomersWorkspace />
    </Suspense>
  )
}
