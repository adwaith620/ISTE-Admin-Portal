"use server";

import { z } from "zod";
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
  createExecomMemberSchema,
  type CreateExecomMemberValues,
  type ExecomMemberRow,
} from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const execomUpdateSchema = z
  .array(
    z.object({
      id: z.number().int().positive(),
      imageUrl: z.string().url(),
      imagePath: z.string().regex(/^execom\/[a-z0-9-]+\.webp$/i, "Invalid execom image path"),
    }),
  )
  .min(1)
  .max(100);

/** Validates that a public storage URL belongs to this Supabase project's execom folder. */
function assertValidExecomImageUrl(imageUrl: string, imagePath: string): void {
  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const expectedPrefix = `${supabaseBase}/storage/v1/object/public/${STORAGE_BUCKETS.publicMedia}/`;
  if (!supabaseBase || !imageUrl.startsWith(`${expectedPrefix}${imagePath}`)) {
    throw new Error("Invalid execom image URL.");
  }
}

/** Fetches all Execom members stored in Supabase. */
export async function fetchExecomPhotos(): Promise<ExecomMemberRow[]> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  return listRecords<ExecomMemberRow>({
    table: DB_TABLES.execom,
    orderBy: { column: "id", ascending: true },
  });
}

/** Adds a new Execom member with photo to Supabase and revalidates the ISTE site. */
export async function addExecomMember(
  input: CreateExecomMemberValues,
): Promise<ExecomMemberRow> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const parsed = createExecomMemberSchema.parse(input);
  assertValidExecomImageUrl(parsed.imageUrl, parsed.imagePath);

  const created = await createRecord<ExecomMemberRow>({
    table: DB_TABLES.execom,
    payload: {
      name: parsed.name,
      position: parsed.position,
      seniority: parsed.seniority,
      image_url: parsed.imageUrl,
      image_path: parsed.imagePath,
      updated_by: profile.id,
    },
  });

  await triggerSiteRevalidation("iste");
  return created;
}

/** Updates staged Execom member photos in Supabase and removes replaced storage files. */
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

  await removeStorageObjects(obsoletePaths, STORAGE_BUCKETS.publicMedia, supabase);
  await triggerSiteRevalidation("iste");
  return fetchExecomPhotos();
}

/** Deletes an Execom member from Supabase and cleans up their stored photo. */
export async function deleteExecomMember(id: number): Promise<void> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  await deleteRecord<ExecomMemberRow>({
    table: DB_TABLES.execom,
    match: { id },
    storageBucket: STORAGE_BUCKETS.publicMedia,
    getCleanupPaths: (row) => [row.image_path],
  });

  await triggerSiteRevalidation("iste");
}
