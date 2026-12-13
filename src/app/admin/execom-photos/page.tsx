import { fetchExecomPhotos } from "@/app/actions/execom-photos";
import { ExecomPhotosManager } from "@/components/execom-photos-manager";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminExecomPhotosPage() {
  const [profile, members] = await Promise.all([
    requireRole(["admin", "tech", "tech-head"]),
    fetchExecomPhotos(),
  ]);

  return <ExecomPhotosManager profile={profile} initialMembers={members} />;
}
