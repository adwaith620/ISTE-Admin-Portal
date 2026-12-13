import { fetchDeadlines } from "@/app/actions/deadlines";
import { DeadlinesManager } from "@/components/deadlines-manager";
import { requireRole } from "@/lib/auth";
import { USER_ROLES } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export default async function AdminDeadlinesPage() {
  const [profile, deadlines] = await Promise.all([
    requireRole([...USER_ROLES]),
    fetchDeadlines(),
  ]);

  return <DeadlinesManager profile={profile} initialDeadlines={deadlines} />;
}
