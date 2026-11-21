import type { Metadata } from "next"

import { ProfileSettings } from "@/components/desk/settings/profile-settings"

export const metadata: Metadata = { title: "Profile" }

export default function ProfilePage() {
  return <ProfileSettings />
}
