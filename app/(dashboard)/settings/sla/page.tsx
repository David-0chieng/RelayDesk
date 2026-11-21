import type { Metadata } from "next"

import { SlaSettings } from "@/components/desk/settings/developer-settings"
import { requireAdmin } from "@/lib/server/auth/dal"
import { listSlaPolicies } from "@/lib/server/services/admin"

export const metadata: Metadata = { title: "SLA policies" }

export default async function SlaPage() {
  const session = await requireAdmin()
  const policies = await listSlaPolicies(session.workspace.id)
  return (
    <SlaSettings
      defaultPolicyId={session.workspace.settings.defaultSlaPolicyId}
      policies={policies.map((policy) => ({
        id: policy.id,
        name: policy.name,
        description: policy.description,
        firstResponseMinutes: policy.firstResponseMinutes,
        nextResponseMinutes: policy.nextResponseMinutes,
        resolutionMinutes: policy.resolutionMinutes,
        businessHoursOnly: policy.businessHoursOnly,
      }))}
    />
  )
}
