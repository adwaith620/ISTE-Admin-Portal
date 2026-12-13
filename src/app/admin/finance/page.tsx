import Link from "next/link";
import { fetchMembershipQrs } from "@/app/actions/qr";
import { PortalHeader } from "@/components/portal-header";
import { requireRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const [profile, qrs] = await Promise.all([
    requireRole(["admin", "finance"]),
    fetchMembershipQrs(),
  ]);

  const configuredCount = qrs.filter((q) => Boolean(q.image_url)).length;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Finance
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Membership fee tiers and payment QR readiness overview.
          </p>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Membership Tiers
            </p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {qrs.length}
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Active Payment QRs
            </p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {configuredCount} / {qrs.length}
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 flex flex-col justify-between">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              QR Management
            </p>
            <Link
              href="/admin/qr"
              className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:underline"
            >
              Open QR Updation →
            </Link>
          </div>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Membership Tier Status
            </h2>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {qrs.map((q) => (
              <div key={q.amount} className="px-5 py-3 flex items-center justify-between text-sm">
                <span className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                  ₹{q.amount} Membership
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-medium ${
                    q.image_url
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {q.image_url ? "QR Active" : "Not Uploaded"}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
