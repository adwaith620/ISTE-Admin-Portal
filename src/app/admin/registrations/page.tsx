import { fetchRegistrationsSheet } from "@/app/actions/registrations";
import { RegistrationsBoard } from "@/components/registrations-board";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminRegistrationsPage() {
  const [profile, sheet] = await Promise.all([
    requireRole(["admin", "pr", "tech", "finance", "member"]),
    fetchRegistrationsSheet(),
  ]);

  return <RegistrationsBoard profile={profile} initialSheet={sheet} />;
}
