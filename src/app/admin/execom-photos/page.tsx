import { fetchExecomPhotos } from "@/app/actions/execom-photos";
import { ExecomPhotosManager } from "@/components/execom-photos-manager";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminExecomPhotosPage() {
  const [profile, members] = await Promise.all([
    requireRole(ROLE_GROUPS.TECH),
    fetchExecomPhotos(),
  ]);

  return <ExecomPhotosManager profile={profile} initialMembers={members} />;
}
