import type { Metadata } from "next"
import { Suspense } from "react"

import { ReportsPage } from "@/components/desk/reports/report-pages"

export const metadata: Metadata = { title: "Reports" }

export default function Reports() {
  return (
    <Suspense>
      <ReportsPage />
    </Suspense>
  )
}
