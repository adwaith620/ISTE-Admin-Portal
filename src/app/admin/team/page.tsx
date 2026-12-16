import { fetchTeamMembers } from "@/app/actions/team";
import { TeamManager } from "@/components/team-manager";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const [profile, members] = await Promise.all([
    requireRole(ROLE_GROUPS.ADMIN),
    fetchTeamMembers(),
  ]);

  return <TeamManager profile={profile} initialMembers={members} />;
}
