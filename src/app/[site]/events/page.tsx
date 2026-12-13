import { notFound } from "next/navigation";
import { fetchEvents } from "@/app/actions/events";
import { EventsBoard } from "@/components/events-board";
import { requireRole } from "@/lib/auth";
import { isValidSite } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function SiteEventsPage({
  params,
}: {
  params: Promise<{ site: string }>;
}) {
  const { site } = await params;
  if (!isValidSite(site)) notFound();

  const [profile, initialEvents] = await Promise.all([
    requireRole(["admin", "pr", "tech", "finance", "member"]),
    fetchEvents(site),
  ]);

  return <EventsBoard site={site} profile={profile} initialEvents={initialEvents} />;
}
