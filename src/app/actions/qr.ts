"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import {
  DB_TABLES,
  QR_AMOUNTS,
  ROLE_GROUPS,
  STORAGE_BUCKETS,
  STORAGE_PATHS,
  type QrAmount,
} from "@/lib/constants";
import {
  cleanupUnreferencedStoragePaths,
  isMissingTableError,
  listRecords,
  removeStorageObjects,
} from "@/lib/crud";
import { verifyPublicImageAccessible } from "@/lib/image";
import { mutatePrivateJson } from "@/lib/portal-storage";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import type { MembershipQrRow } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const QR_IMAGE_PATH_REGEX = /^qr\/(700|600|500|400|300)-[a-f0-9-]+\.jpg$/i;

const qrUpdateSchema = z
  .array(
    z.object({
      amount: z.union([
        z.literal(700),
        z.literal(600),
        z.literal(500),
        z.literal(400),
        z.literal(300),
      ]),
      imageUrl: z.string().url(),
      imagePath: z.string().regex(QR_IMAGE_PATH_REGEX, "Invalid QR image path"),
    }),
  )
  .min(1)
  .max(5);

/** Builds default empty QR rows for all configured membership tiers. */
function defaultQrs(): MembershipQrRow[] {
  return QR_AMOUNTS.map((amount) => ({
    amount,
    image_url: null,
    image_path: null,
    updated_by: null,
    updated_at: "",
  }));
}

/** Merges stored QR rows with all configured QR amount tiers. */
function mapQrRows(rows: MembershipQrRow[]): MembershipQrRow[] {
  const byAmount = new Map<number, MembershipQrRow>(rows.map((r) => [r.amount, r]));
  return QR_AMOUNTS.map(
    (amount) =>
      byAmount.get(amount) ?? {
        amount,
        image_url: null,
        image_path: null,
        updated_by: null,
        updated_at: "",
      },
  );
}

/** Fetches active membership QR codes across all tiers. */
export async function fetchMembershipQrs(): Promise<MembershipQrRow[]> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  try {
    const rows = await listRecords<MembershipQrRow>({
      table: DB_TABLES.qrs,
      orderBy: { column: "amount", ascending: false },
      fallback: { storagePath: STORAGE_PATHS.qrs, defaultData: defaultQrs() },
    });
    return mapQrRows(rows);
  } catch {
    return defaultQrs();
  }
}

/** Saves staged membership QR replacements and cleans up superseded images. */
export async function pushMembershipQrChanges(
  updates: {
    amount: QrAmount;
    imageUrl: string;
    imagePath: string;
  }[],
): Promise<MembershipQrRow[]> {
  const profile = await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const parsedUpdates = qrUpdateSchema.parse(updates);
  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const expectedPrefix = `${supabaseBase}/storage/v1/object/public/${STORAGE_BUCKETS.publicMedia}/`;

  for (const u of parsedUpdates) {
    if (
      !supabaseBase ||
      u.imageUrl.startsWith("blob:") ||
      u.imageUrl.startsWith("data:") ||
      !u.imageUrl.startsWith(`${expectedPrefix}${u.imagePath}`)
    ) {
      throw new Error("Invalid QR image URL.");
    }
    await verifyPublicImageAccessible(u.imageUrl, "image/");
  }

  const supabase = await createClient();
  let usedFallback = false;
  const pathsToDelete: string[] = [];

  for (const item of parsedUpdates) {
    const { data: existingDb } = await supabase
      .from(DB_TABLES.qrs)
      .select("image_path")
      .eq("amount", item.amount)
      .maybeSingle();

    const { error } = await supabase
      .from(DB_TABLES.qrs)
      .upsert(
        {
          amount: item.amount,
          image_url: item.imageUrl,
          image_path: item.imagePath,
          updated_by: profile.id,
        },
        { onConflict: "amount" },
      );

    if (error) {
      if (isMissingTableError(error.message)) {
        usedFallback = true;
        break;
      }
      throw new Error(error.message);
    }

    const dbOldPath = (existingDb as { image_path?: string | null } | null)?.image_path;
    if (dbOldPath && dbOldPath !== item.imagePath) {
      pathsToDelete.push(dbOldPath);
    }
  }

  if (usedFallback) {
    const oldPathsFromFallback = await mutatePrivateJson<MembershipQrRow[], string[]>(
      STORAGE_PATHS.qrs,
      defaultQrs(),
      (current) => {
        const map = new Map<number, MembershipQrRow>(
          (Array.isArray(current) && current.length > 0 ? current : defaultQrs()).map((r) => [
            r.amount,
            r,
          ]),
        );
        const obsolete: string[] = [];
        for (const item of parsedUpdates) {
          const prevRow = map.get(item.amount);
          if (prevRow?.image_path && prevRow.image_path !== item.imagePath) {
            obsolete.push(prevRow.image_path);
          }
          map.set(item.amount, {
            amount: item.amount,
            image_url: item.imageUrl,
            image_path: item.imagePath,
            updated_by: profile.id,
            updated_at: new Date().toISOString(),
          });
        }
        return { next: QR_AMOUNTS.map((a) => map.get(a)!), result: obsolete };
      },
    );
    pathsToDelete.push(...oldPathsFromFallback);
  }

  const newPaths = new Set(parsedUpdates.map((u) => u.imagePath));
  const safeToDelete = pathsToDelete.filter((p) => !newPaths.has(p));
  await removeStorageObjects(safeToDelete, STORAGE_BUCKETS.publicMedia, supabase);
  await Promise.all([triggerSiteRevalidation("iste"), triggerSiteRevalidation("athena")]);
  return fetchMembershipQrs();
}

/** Removes newly uploaded QR files only if no committed QR row references them. */
export async function cleanupUnreferencedQrUploads(
  paths: string[],
): Promise<{ removed: string[]; retained: string[] }> {
  await requireRole(ROLE_GROUPS.TECH, { redirectOnFail: false });
  const validPaths = z
    .array(z.string().regex(QR_IMAGE_PATH_REGEX, "Invalid QR image path"))
    .max(5)
    .parse(paths);

  return cleanupUnreferencedStoragePaths({
    table: DB_TABLES.qrs,
    column: "image_path",
    candidatePaths: validPaths,
    bucket: STORAGE_BUCKETS.publicMedia,
    fallback: {
      storagePath: STORAGE_PATHS.qrs,
      defaultData: defaultQrs() as unknown as Array<Record<string, unknown>>,
    },
  });
}
