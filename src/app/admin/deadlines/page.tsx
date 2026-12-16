import { fetchDeadlines } from "@/app/actions/deadlines";
import { DeadlinesManager } from "@/components/deadlines-manager";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminDeadlinesPage() {
  const [profile, deadlines] = await Promise.all([
    requireRole(ROLE_GROUPS.ALL),
    fetchDeadlines(),
  ]);

  return <DeadlinesManager profile={profile} initialDeadlines={deadlines} />;
}
