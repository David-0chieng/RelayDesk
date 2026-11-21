import type { Metadata } from "next"
import { Suspense } from "react"

import { CustomersWorkspace } from "@/components/desk/customers/customers-workspace"

export const metadata: Metadata = { title: "Customer" }

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense>
      <CustomersWorkspace selectedId={id} />
    </Suspense>
  )
}
