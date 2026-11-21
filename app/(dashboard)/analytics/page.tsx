import type { Metadata } from "next"
import { Suspense } from "react"

import { AnalyticsPage } from "@/components/desk/reports/report-pages"

export const metadata: Metadata = { title: "Analytics" }

export default function Analytics() {
  return (
    <Suspense>
      <AnalyticsPage />
    </Suspense>
  )
}
