import { fetchTeamMembers } from "@/app/actions/team";
import { TeamManager } from "@/components/team-manager";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const [profile, members] = await Promise.all([
    requireRole(["admin"]),
    fetchTeamMembers(),
  ]);

  return <TeamManager currentUserId={profile.id} initialMembers={members} />;
}
