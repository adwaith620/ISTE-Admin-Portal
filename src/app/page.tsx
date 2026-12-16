import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import { requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/constants";
import { SITE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function PortalSwitcherPage() {
  const profile = await requireRole(ROLE_GROUPS.EVENTS);

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-3xl mx-auto flex flex-col gap-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Select a workspace
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Manage event schedules, posters, and guidelines for each portal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
            {(["iste", "athena"] as const).map((key) => {
              const site = SITE_CONFIG[key];
              return (
                <Link
                  key={key}
                  href={`/${key}/events`}
                  className="group h-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-6 flex flex-col justify-between gap-6 transition-colors hover:border-zinc-400 dark:hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                >
                  <div className="flex flex-col gap-4">
                    <div className="w-10 h-10 rounded-md bg-zinc-900 dark:bg-zinc-800 p-1.5 flex items-center justify-center shrink-0">
                      <img
                        src={site.logo}
                        alt={`${site.label} logo`}
                        className={`w-full h-full object-contain ${site.invertLogo ? "brightness-0 invert" : ""}`}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                        {site.label}
                      </h2>
                      <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {site.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-zinc-100 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    <span>Open {site.label}</span>
                    <ArrowRightIcon className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
