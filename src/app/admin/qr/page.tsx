import { fetchMembershipQrs } from "@/app/actions/qr";
import { QrManager } from "@/components/qr-manager";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminQrPage() {
  const [profile, qrs] = await Promise.all([
    requireRole(ROLE_GROUPS.TECH),
    fetchMembershipQrs(),
  ]);

  return <QrManager profile={profile} initialQrs={qrs} />;
}
