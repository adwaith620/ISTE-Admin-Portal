"use server";

import { requireRole } from "@/lib/auth";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import {
  eventFormSchema,
  type EventFormValues,
  type EventPoster,
  type EventRow,
  type EventStatus,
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

function normalizeCoordinators(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is string => typeof c === "string" && c.trim().length > 0);
}

function normalizeEventRow(row: EventRow): EventRow {
  const posters = normalizePosters(row);
  return {
    ...row,
    posters,
    program_coordinators: normalizeCoordinators(row.program_coordinators),
    registration_open: Boolean(row.registration_open),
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

function isMissingColumnError(message: string): boolean {
  return /column .* of relation .* does not exist|Could not find the .* column/i.test(message);
}

export async function fetchEvents(site: SiteKey): Promise<EventRow[]> {
  await requireRole(["admin", "pr", "pr-head"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .select("*")
    .eq("site", site)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as EventRow[]).map(normalizeEventRow);
}

export async function updateEventStatus(
  id: string,
  site: SiteKey,
  status: EventStatus,
): Promise<EventRow> {
  const profile = await requireRole(["admin", "pr", "pr-head"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("events")
    .update({ status, updated_by: profile.id })
    .eq("id", id)
    .eq("site", site)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  await triggerSiteRevalidation(site);
  return normalizeEventRow(data as EventRow);
}

export async function saveEvent(
  input: EventFormValues,
  removedPosterPaths?: string[],
): Promise<EventRow> {
  const profile = await requireRole(["admin", "pr", "pr-head"], { redirectOnFail: false });
  const parsed = eventFormSchema.parse(input);
  const supabase = await createClient();

  const posters: EventPoster[] =
    parsed.posters && parsed.posters.length > 0
      ? parsed.posters
      : parsed.poster_url
        ? [{ url: parsed.poster_url, path: parsed.poster_path ?? "", label: "" }]
        : [];

  const primary = posters[0] ?? null;
  const coordinators = (parsed.program_coordinators ?? [])
    .map((c) => c.trim())
    .filter(Boolean);

  const corePayload = {
    site: parsed.site,
    status: parsed.status,
    title: parsed.title,
    description: parsed.description,
    event_date: parsed.event_date || null,
    venue: parsed.venue || null,
    registration_link: parsed.registration_open ? parsed.registration_link || null : null,
    poster_url: primary?.url ?? null,
    poster_path: primary?.path || null,
    updated_by: profile.id,
  };

  const extendedPayload = {
    ...corePayload,
    registration_open: parsed.registration_open,
    program_coordinators: coordinators,
    posters,
  };

  let saved: EventRow;
  if (parsed.id) {
    let { data, error } = await supabase
      .from("events")
      .update(extendedPayload)
      .eq("id", parsed.id)
      .select("*")
      .single();

    if (error && isMissingColumnError(error.message)) {
      const retry = await supabase
        .from("events")
        .update(corePayload)
        .eq("id", parsed.id)
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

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
    let { data, error } = await supabase
      .from("events")
      .insert(extendedPayload)
      .select("*")
      .single();

    if (error && isMissingColumnError(error.message)) {
      const retry = await supabase
        .from("events")
        .insert(corePayload)
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) throw new Error(error.message);
    saved = normalizeEventRow(data as EventRow);
  }

  await triggerSiteRevalidation(parsed.site);
  return saved;
}

export async function deleteEvent(id: string, site: SiteKey): Promise<void> {
  await requireRole(["admin", "pr", "pr-head"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .eq("site", site)
    .maybeSingle();

  const { error } = await supabase.from("events").delete().eq("id", id).eq("site", site);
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
