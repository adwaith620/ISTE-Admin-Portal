import { fetchAthenaEventRegs, fetchLiveMembershipData } from "@/app/actions/registrations";
import { RegistrationsBoard } from "@/components/registrations-board";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

/** Server page rendering live ISTE membership data and Athena event registrations. */
export default async function AdminRegistrationsPage() {
  const [profile, liveMembership, athenaEvents] = await Promise.all([
    requireRole(ROLE_GROUPS.REG),
    fetchLiveMembershipData(),
    fetchAthenaEventRegs(),
  ]);

  return (
    <RegistrationsBoard
      profile={profile}
      initialMembership={liveMembership}
      initialAthenaEvents={athenaEvents}
    />
  );
}
