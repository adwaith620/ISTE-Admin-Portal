"use server";

import { requireRole } from "@/lib/auth";
import { DB_TABLES, ROLE_GROUPS, STORAGE_BUCKETS } from "@/lib/constants";
import {
  createRecord,
  deleteRecord,
  listRecords,
  removeStorageObjects,
  updateRecord,
} from "@/lib/crud";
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

/** Normalizes poster arrays and falls back to legacy single poster fields. */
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

/** Filters valid non-empty coordinator names from raw row data. */
function normalizeCoordinators(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is string => typeof c === "string" && c.trim().length > 0);
}

/** Ensures every event row has consistent poster and coordinator fields. */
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

/** Collects unique storage paths referenced by an event's posters. */
function collectStoragePaths(posters: EventPoster[], singlePath?: string | null): string[] {
  const set = new Set<string>();
  for (const p of posters) {
    if (p.path) set.add(p.path);
  }
  if (singlePath) set.add(singlePath);
  return Array.from(set);
}

/** Fetches all events for the given portal site, newest first. */
export async function fetchEvents(site: SiteKey): Promise<EventRow[]> {
  await requireRole(ROLE_GROUPS.EVENTS, { redirectOnFail: false });
  return listRecords<EventRow>({
    table: DB_TABLES.events,
    filters: { site },
    orderBy: { column: "created_at", ascending: false },
    normalize: normalizeEventRow,
  });
}

/** Moves an event to a new status column and revalidates the target site. */
export async function updateEventStatus(
  id: string,
  site: SiteKey,
  status: EventStatus,
): Promise<EventRow> {
  const profile = await requireRole(ROLE_GROUPS.EVENTS, { redirectOnFail: false });
  const updated = await updateRecord<EventRow>({
    table: DB_TABLES.events,
    match: { id, site },
    payload: { status, updated_by: profile.id },
    normalize: normalizeEventRow,
    notFoundMessage: "Event not found.",
  });

  await triggerSiteRevalidation(site);
  return updated;
}

/** Creates a new event or updates an existing one, cleaning up removed posters. */
export async function saveEvent(
  input: EventFormValues,
  removedPosterPaths?: string[],
): Promise<EventRow> {
  const profile = await requireRole(ROLE_GROUPS.EVENTS, { redirectOnFail: false });
  const parsed = eventFormSchema.parse(input);
  const supabase = await createClient();

  const posters: EventPoster[] =
    parsed.posters && parsed.posters.length > 0
      ? parsed.posters
      : parsed.poster_url
        ? [{ url: parsed.poster_url, path: parsed.poster_path ?? "", label: "" }]
        : [];

  const primary = posters[0] ?? null;
  const coordinators = (parsed.program_coordinators ?? []).map((c) => c.trim()).filter(Boolean);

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
    saved = await updateRecord<EventRow>({
      table: DB_TABLES.events,
      match: { id: parsed.id, site: parsed.site },
      payload: extendedPayload,
      fallbackPayload: corePayload,
      normalize: normalizeEventRow,
      notFoundMessage: "Event not found.",
      client: supabase,
    });

    if (removedPosterPaths && removedPosterPaths.length > 0) {
      const activePaths = new Set(collectStoragePaths(posters));
      const toRemove = removedPosterPaths.filter((p) => p && !activePaths.has(p));
      await removeStorageObjects(toRemove, STORAGE_BUCKETS.publicMedia, supabase);
    }
  } else {
    saved = await createRecord<EventRow>({
      table: DB_TABLES.events,
      payload: extendedPayload,
      fallbackPayload: corePayload,
      normalize: normalizeEventRow,
      client: supabase,
    });
  }

  await triggerSiteRevalidation(parsed.site);
  return saved;
}

/** Deletes an event and removes its uploaded poster images from storage. */
export async function deleteEvent(id: string, site: SiteKey): Promise<void> {
  await requireRole(ROLE_GROUPS.EVENTS, { redirectOnFail: false });
  await deleteRecord<EventRow>({
    table: DB_TABLES.events,
    match: { id, site },
    normalize: normalizeEventRow,
    storageBucket: STORAGE_BUCKETS.publicMedia,
    getCleanupPaths: (row) => collectStoragePaths(row.posters, row.poster_path),
  });

  await triggerSiteRevalidation(site);
}
