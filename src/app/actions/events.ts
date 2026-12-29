"use server";

import { requireRole } from "@/lib/auth";
import { DB_TABLES, ROLE_GROUPS, STORAGE_BUCKETS } from "@/lib/constants";
import {
  createRecord,
  deleteRecord,
  isMissingColumnError,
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

/** Ensures every event row has consistent poster, coordinator, and publishing fields. */
function normalizeEventRow(row: EventRow): EventRow {
  const posters = normalizePosters(row);
  return {
    ...row,
    posters,
    program_coordinators: normalizeCoordinators(row.program_coordinators),
    registration_open: Boolean(row.registration_open),
    is_published: row.is_published === undefined ? true : Boolean(row.is_published),
    show_on_iste: Boolean(row.show_on_iste),
    display_order: typeof row.display_order === "number" ? row.display_order : 0,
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

/** Fetches all events for the given portal site, ordered by display_order then newest. */
export async function fetchEvents(site: SiteKey): Promise<EventRow[]> {
  await requireRole(ROLE_GROUPS.EVENTS, { redirectOnFail: false });
  const rows = await listRecords<EventRow>({
    table: DB_TABLES.events,
    filters: { site },
    orderBy: { column: "created_at", ascending: false },
    normalize: normalizeEventRow,
  });
  // Sort client-side by display_order so legacy schemas without the column keep working seamlessly.
  return rows.sort((a, b) => {
    const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(b.created_at).localeCompare(String(a.created_at));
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

/**
 * Creates or updates an event while preserving omitted optional fields.
 * Intentional clearing is signalled by an explicit empty string (""),
 * whereas undefined leaves the existing database value untouched.
 */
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

  const corePayload: Record<string, unknown> = {
    site: parsed.site,
    status: parsed.status,
    title: parsed.title,
    description: parsed.description,
    poster_url: primary?.url ?? null,
    poster_path: primary?.path || null,
    updated_by: profile.id,
  };

  // Preserve omitted optional fields; only write null when the caller explicitly passes "".
  if (parsed.event_date !== undefined) corePayload.event_date = parsed.event_date || null;
  if (parsed.venue !== undefined) corePayload.venue = parsed.venue || null;
  // Never wipe registration_link just because registration_open is false.
  if (parsed.registration_link !== undefined) {
    corePayload.registration_link = parsed.registration_link || null;
  }

  const extendedPayload: Record<string, unknown> = {
    ...corePayload,
    registration_open: parsed.registration_open,
    program_coordinators: coordinators,
    posters,
  };

  const phase3bPayload: Record<string, unknown> = {
    ...extendedPayload,
    is_published: parsed.is_published,
    show_on_iste: parsed.site === "athena" ? Boolean(parsed.show_on_iste) : false,
    display_order: parsed.display_order,
  };
  if (parsed.slug !== undefined) phase3bPayload.slug = parsed.slug || null;
  if (parsed.reg_fee !== undefined) phase3bPayload.reg_fee = parsed.reg_fee || null;
  if (parsed.reg_deadline !== undefined) phase3bPayload.reg_deadline = parsed.reg_deadline || null;

  const hasPhase3bValues =
    Boolean(parsed.slug && parsed.slug.trim()) ||
    Boolean(parsed.reg_fee && parsed.reg_fee.trim()) ||
    Boolean(parsed.reg_deadline && parsed.reg_deadline.trim()) ||
    parsed.is_published === false ||
    (parsed.site === "athena" && parsed.show_on_iste === true) ||
    parsed.display_order > 0;

  let saved: EventRow;
  const runWrite = async (
    payload: Record<string, unknown>,
    fallbackPayload?: Record<string, unknown>,
  ) => {
    if (parsed.id) {
      return updateRecord<EventRow>({
        table: DB_TABLES.events,
        match: { id: parsed.id, site: parsed.site },
        payload,
        fallbackPayload,
        normalize: normalizeEventRow,
        notFoundMessage: "Event not found.",
        client: supabase,
      });
    }
    return createRecord<EventRow>({
      table: DB_TABLES.events,
      payload,
      fallbackPayload,
      normalize: normalizeEventRow,
      client: supabase,
    });
  };

  try {
    // Do NOT silently drop Phase 3B fields if the migration is missing.
    saved = await runWrite(phase3bPayload, hasPhase3bValues ? undefined : extendedPayload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (isMissingColumnError(msg)) {
      if (hasPhase3bValues) {
        throw new Error(
          "Phase 3B database migration is required before saving slug, fee, deadline, draft visibility, Show on ISTE, or display order. Your form values were preserved.",
        );
      }
      saved = await runWrite(extendedPayload, corePayload);
    } else {
      throw err;
    }
  }

  if (parsed.id && removedPosterPaths && removedPosterPaths.length > 0) {
    const activePaths = new Set(collectStoragePaths(posters));
    const candidates = removedPosterPaths.filter((p) => p && !activePaths.has(p));
    if (candidates.length > 0) {
      try {
        // Verify no other event row still references the path before removing from Storage.
        const { data: allEventMedia } = await supabase
          .from(DB_TABLES.events)
          .select("poster_path,posters");
        const stillReferenced = new Set<string>();
        for (const row of (allEventMedia ?? []) as Array<{ poster_path?: string | null; posters?: EventPoster[] | null }>) {
          if (row.poster_path) stillReferenced.add(row.poster_path);
          if (Array.isArray(row.posters)) {
            for (const p of row.posters) {
              if (p?.path) stillReferenced.add(p.path);
            }
          }
        }
        const safeToRemove = candidates.filter((p) => !stillReferenced.has(p));
        await removeStorageObjects(safeToRemove, STORAGE_BUCKETS.publicMedia, supabase);
      } catch (cleanupErr) {
        console.error("[events:cleanup] Failed to remove old poster paths:", cleanupErr);
      }
    }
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
