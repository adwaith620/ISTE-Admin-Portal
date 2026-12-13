"use server";

import { requireRole } from "@/lib/auth";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import {
  eventFormSchema,
  type EventFormValues,
  type EventPoster,
  type EventRow,
} from "@/lib/schemas";
import type { SiteKey } from "@/lib/site-config";
import { createClient } from "@/lib/supabase/server";

function normalizePosters(row: Partial<EventRow>): EventPoster[] {
  if (Array.isArray(row.posters) && row.posters.length > 0) {
    return row.posters
      .filter((p): p is EventPoster => Boolean(p && typeof p.url === "string" && p.url.length > 0))
      .map((p) => ({
        url: p.url,
        path: typeof p.path === "string" ? p.path : "",
        label: typeof p.label === "string" ? p.label : "",
      }));
  }
  if (row.poster_url) {
    return [{ url: row.poster_url, path: row.poster_path ?? "", label: "" }];
  }
  return [];
}

function normalizeEventRow(row: EventRow): EventRow {
  const posters = normalizePosters(row);
  return {
    ...row,
    posters,
    poster_url: row.poster_url ?? posters[0]?.url ?? null,
    poster_path: row.poster_path ?? (posters[0]?.path || null),
  };
}

function collectStoragePaths(posters: EventPoster[], singlePath?: string | null): string[] {
  const set = new Set<string>();
  for (const p of posters) {
    if (p.path) set.add(p.path);
  }
  if (singlePath) set.add(singlePath);
  return Array.from(set);
}

export async function fetchEvents(site: SiteKey): Promise<EventRow[]> {
  await requireRole(["admin", "pr"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("site", site)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as EventRow[]).map(normalizeEventRow);
}

export async function saveEvent(
  input: EventFormValues,
  removedPosterPaths?: string[],
): Promise<EventRow> {
  const profile = await requireRole(["admin", "pr"], { redirectOnFail: false });
  const parsed = eventFormSchema.parse(input);
  const supabase = await createClient();

  const posters: EventPoster[] =
    parsed.posters && parsed.posters.length > 0
      ? parsed.posters
      : parsed.poster_url
        ? [{ url: parsed.poster_url, path: parsed.poster_path ?? "", label: "" }]
        : [];

  const primary = posters[0] ?? null;

  const payload = {
    site: parsed.site,
    status: parsed.status,
    title: parsed.title,
    description: parsed.description || null,
    event_date: parsed.event_date || null,
    venue: parsed.venue || null,
    registration_link: parsed.registration_link || null,
    poster_url: primary?.url ?? null,
    poster_path: primary?.path || null,
    posters,
    updated_by: profile.id,
  };

  let saved: EventRow;
  if (parsed.id) {
    const { data, error } = await supabase
      .from("events")
      .update(payload)
      .eq("id", parsed.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    saved = normalizeEventRow(data as EventRow);

    if (removedPosterPaths && removedPosterPaths.length > 0) {
      const activePaths = new Set(collectStoragePaths(posters));
      const toRemove = removedPosterPaths.filter((p) => p && !activePaths.has(p));
      if (toRemove.length > 0) {
        await supabase.storage.from("event-posters").remove(toRemove);
      }
    }
  } else {
    const { data, error } = await supabase
      .from("events")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    saved = normalizeEventRow(data as EventRow);
  }

  await triggerSiteRevalidation(parsed.site);
  return saved;
}

export async function deleteEvent(id: string, site: SiteKey): Promise<void> {
  await requireRole(["admin", "pr"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("events")
    .select("poster_path, posters")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);

  if (existing) {
    const paths = collectStoragePaths(
      normalizePosters(existing as Partial<EventRow>),
      (existing as { poster_path?: string | null }).poster_path,
    );
    if (paths.length > 0) {
      await supabase.storage.from("event-posters").remove(paths);
    }
  }

  await triggerSiteRevalidation(site);
}
