import { PortalHeader } from "@/components/portal-header";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const profile = await requireRole(ROLE_GROUPS.FINANCE);

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Finance
        </h1>

        <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-16 px-6 text-center">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">To be added</p>
        </div>
      </main>
    </div>
  );
}
