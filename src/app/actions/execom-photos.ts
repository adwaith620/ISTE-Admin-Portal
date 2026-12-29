"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { DB_TABLES, DEFAULT_EXECOM_YEAR, ROLE_GROUPS, STORAGE_BUCKETS } from "@/lib/constants";
import {
  cleanupUnreferencedStoragePaths,
  createRecord,
  deleteRecord,
  isMissingColumnError,
  listRecords,
  updateRecord,
} from "@/lib/crud";
import { verifyPublicImageAccessible } from "@/lib/image";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import {
  createExecomMemberSchema,
  updateExecomMemberSchema,
  type CreateExecomMemberValues,
  type ExecomMemberRow,
  type UpdateExecomMemberValues,
} from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const EXECOM_IMAGE_PATH_REGEX = /^execom\/[a-z0-9._-]+\.(webp|jpe?g|png)$/i;

const execomUpdateSchema = z
  .array(
    z.object({
      id: z.number().int().positive(),
      imageUrl: z.string().url(),
      imagePath: z.string().regex(EXECOM_IMAGE_PATH_REGEX, "Invalid execom image path"),
    }),
  )
  .min(1)
  .max(100);

/** Validates that a public storage URL belongs to this Supabase project's execom folder. */
function assertValidExecomImageUrl(imageUrl: string, imagePath: string): void {
  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const expectedPrefix = `${supabaseBase}/storage/v1/object/public/${STORAGE_BUCKETS.publicMedia}/`;
  if (
    !supabaseBase ||
    imageUrl.startsWith("blob:") ||
    imageUrl.startsWith("data:") ||
    !imageUrl.startsWith(`${expectedPrefix}${imagePath}`)
  ) {
    throw new Error("Invalid execom image URL.");
  }
}

/** Normalizes optional Phase 3B tenure fields when running on legacy or migrated schemas. */
function normalizeExecomRow(row: ExecomMemberRow): ExecomMemberRow {
  return {
    ...row,
    academic_year: row.academic_year ?? DEFAULT_EXECOM_YEAR,
    is_active: row.is_active === undefined ? true : Boolean(row.is_active),
    display_order: typeof row.display_order === "number" ? row.display_order : 0,
    archived_at: row.archived_at ?? null,
  };
}

/** Fetches all Execom members ordered by display_order then id (legacy-schema safe). */
export async function fetchExecomPhotos(): Promise<ExecomMemberRow[]> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const rows = await listRecords<ExecomMemberRow>({
    table: DB_TABLES.execom,
    orderBy: { column: "id", ascending: true },
    normalize: normalizeExecomRow,
  });
  return rows.sort((a, b) => {
    const activeDiff = Number(Boolean(b.is_active)) - Number(Boolean(a.is_active));
    if (activeDiff !== 0) return activeDiff;
    const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.id - b.id;
  });
}

/** Adds a new Execom member with photo to Supabase and revalidates the ISTE site. */
export async function addExecomMember(
  input: CreateExecomMemberValues,
): Promise<ExecomMemberRow> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const parsed = createExecomMemberSchema.parse(input);
  assertValidExecomImageUrl(parsed.imageUrl, parsed.imagePath);
  await verifyPublicImageAccessible(parsed.imageUrl, "image/");

  const corePayload = {
    name: parsed.name,
    position: parsed.position,
    seniority: parsed.seniority,
    image_url: parsed.imageUrl,
    image_path: parsed.imagePath,
    updated_by: profile.id,
  };

  const extendedPayload = {
    ...corePayload,
    academic_year: parsed.academic_year,
    is_active: parsed.is_active,
    display_order: parsed.display_order,
    archived_at: parsed.is_active ? null : new Date().toISOString(),
  };

  const hasPhase3bValues =
    parsed.academic_year !== DEFAULT_EXECOM_YEAR ||
    parsed.is_active === false ||
    parsed.display_order > 0;

  let created: ExecomMemberRow;
  try {
    created = await createRecord<ExecomMemberRow>({
      table: DB_TABLES.execom,
      payload: extendedPayload,
      fallbackPayload: hasPhase3bValues ? undefined : corePayload,
      normalize: normalizeExecomRow,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (hasPhase3bValues && isMissingColumnError(msg)) {
      throw new Error(
        "Phase 3B database migration is required before saving academic year, archive status, or display order.",
      );
    }
    throw err;
  }

  await triggerSiteRevalidation("iste");
  return created;
}

/** Updates Execom member metadata, academic year, display order, or active/archive status. */
export async function updateExecomMember(
  input: UpdateExecomMemberValues,
): Promise<ExecomMemberRow> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const parsed = updateExecomMemberSchema.parse(input);

  const corePayload: Record<string, unknown> = {
    name: parsed.name,
    position: parsed.position,
    seniority: parsed.seniority,
    updated_by: profile.id,
  };

  const extendedPayload: Record<string, unknown> = { ...corePayload };
  if (parsed.academic_year !== undefined) extendedPayload.academic_year = parsed.academic_year;
  if (parsed.display_order !== undefined) extendedPayload.display_order = parsed.display_order;
  if (parsed.is_active !== undefined) {
    extendedPayload.is_active = parsed.is_active;
    extendedPayload.archived_at = parsed.is_active ? null : new Date().toISOString();
  }

  const hasPhase3bValues =
    (parsed.academic_year !== undefined && parsed.academic_year !== DEFAULT_EXECOM_YEAR) ||
    parsed.is_active === false ||
    (parsed.display_order !== undefined && parsed.display_order > 0);

  let updated: ExecomMemberRow;
  try {
    updated = await updateRecord<ExecomMemberRow>({
      table: DB_TABLES.execom,
      match: { id: parsed.id },
      payload: extendedPayload,
      fallbackPayload: hasPhase3bValues ? undefined : corePayload,
      normalize: normalizeExecomRow,
      notFoundMessage: "Execom member not found.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (hasPhase3bValues && isMissingColumnError(msg)) {
      throw new Error(
        "Phase 3B database migration is required before saving academic year, archive status, or display order.",
      );
    }
    throw err;
  }

  await triggerSiteRevalidation("iste");
  return updated;
}

/** Soft-archives or restores an Execom member without deleting history or photos. */
export async function setExecomMemberActive(
  id: number,
  isActive: boolean,
): Promise<ExecomMemberRow> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const supabase = await createClient();

  try {
    const updated = await updateRecord<ExecomMemberRow>({
      table: DB_TABLES.execom,
      match: { id },
      payload: {
        is_active: isActive,
        archived_at: isActive ? null : new Date().toISOString(),
        updated_by: profile.id,
      },
      normalize: normalizeExecomRow,
      notFoundMessage: "Execom member not found.",
      client: supabase,
    });
    await triggerSiteRevalidation("iste");
    return updated;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (isMissingColumnError(msg)) {
      throw new Error(
        "Archiving requires the Phase 3B database migration (academic_year / is_active / archived_at).",
      );
    }
    throw err;
  }
}

/**
 * Updates staged Execom member photos in Supabase and removes replaced storage
 * files ONLY if no other current or historical member row references them.
 */
export async function pushExecomPhotoChanges(
  updates: {
    id: number;
    imageUrl: string;
    imagePath: string;
  }[],
): Promise<ExecomMemberRow[]> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const parsedUpdates = execomUpdateSchema.parse(updates);
  for (const u of parsedUpdates) {
    assertValidExecomImageUrl(u.imageUrl, u.imagePath);
    await verifyPublicImageAccessible(u.imageUrl, "image/");
  }

  const supabase = await createClient();
  const obsoletePaths: string[] = [];

  for (const item of parsedUpdates) {
    let previousPath: string | null = null;
    await updateRecord<ExecomMemberRow>({
      table: DB_TABLES.execom,
      match: { id: item.id },
      authorize: (existing) => {
        previousPath = existing.image_path ?? null;
      },
      payload: {
        image_url: item.imageUrl,
        image_path: item.imagePath,
        updated_by: profile.id,
      },
      notFoundMessage: "Execom member not found.",
      client: supabase,
    });

    if (previousPath && previousPath !== item.imagePath) {
      obsoletePaths.push(previousPath);
    }
  }

  // Reference-checked cleanup protects shared photos across tenure history rows (e.g. faculty).
  if (obsoletePaths.length > 0) {
    try {
      await cleanupUnreferencedStoragePaths({
        table: DB_TABLES.execom,
        column: "image_path",
        candidatePaths: obsoletePaths,
        bucket: STORAGE_BUCKETS.publicMedia,
        client: supabase,
      });
    } catch (cleanupErr) {
      console.error("[execom:cleanup] Failed to clean replaced paths:", cleanupErr);
    }
  }

  await triggerSiteRevalidation("iste");
  return fetchExecomPhotos();
}

/** Removes newly uploaded Execom photos only if no committed member row references them. */
export async function cleanupUnreferencedExecomUploads(
  paths: string[],
): Promise<{ removed: string[]; retained: string[] }> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const validPaths = z
    .array(z.string().regex(EXECOM_IMAGE_PATH_REGEX, "Invalid execom image path"))
    .max(100)
    .parse(paths);

  return cleanupUnreferencedStoragePaths({
    table: DB_TABLES.execom,
    column: "image_path",
    candidatePaths: validPaths,
    bucket: STORAGE_BUCKETS.publicMedia,
  });
}

/**
 * Deletes an Execom member row from Supabase and removes its stored photo ONLY
 * if no other current or historical member row references the same image_path.
 */
export async function deleteExecomMember(id: number): Promise<void> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const supabase = await createClient();
  let candidatePath: string | null = null;

  await deleteRecord<ExecomMemberRow>({
    table: DB_TABLES.execom,
    match: { id },
    authorize: (row) => {
      candidatePath = row.image_path ?? null;
    },
    client: supabase,
  });

  if (candidatePath) {
    try {
      await cleanupUnreferencedStoragePaths({
        table: DB_TABLES.execom,
        column: "image_path",
        candidatePaths: [candidatePath],
        bucket: STORAGE_BUCKETS.publicMedia,
        client: supabase,
      });
    } catch (cleanupErr) {
      console.error("[execom:cleanup] Failed to clean deleted member photo:", cleanupErr);
    }
  }

  await triggerSiteRevalidation("iste");
}
