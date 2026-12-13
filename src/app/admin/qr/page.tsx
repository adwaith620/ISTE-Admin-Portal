import { fetchMembershipQrs } from "@/app/actions/qr";
import { QrManager } from "@/components/qr-manager";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminQrPage() {
  const [profile, qrs] = await Promise.all([
    requireRole(["admin", "tech", "tech-head"]),
    fetchMembershipQrs(),
  ]);

  return <QrManager profile={profile} initialQrs={qrs} />;
}
