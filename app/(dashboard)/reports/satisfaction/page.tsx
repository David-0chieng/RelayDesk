import type { Metadata } from "next"
import { Suspense } from "react"

import { SatisfactionPage } from "@/components/desk/reports/report-pages"

export const metadata: Metadata = { title: "Customer satisfaction" }

export default function Satisfaction() {
  return (
    <Suspense>
      <SatisfactionPage />
    </Suspense>
  )
}
