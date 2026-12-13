"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { mutatePrivateJson, readPrivateJson } from "@/lib/portal-storage";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import { QR_AMOUNTS, type MembershipQrRow, type QrAmount } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const qrUpdateSchema = z.array(
  z.object({
    amount: z.union([
      z.literal(700),
      z.literal(600),
      z.literal(500),
      z.literal(400),
      z.literal(300),
    ]),
    imageUrl: z.string().url(),
    imagePath: z.string().regex(/^qr\/(700|600|500|400|300)-[a-f0-9-]+\.jpg$/i, "Invalid QR image path"),
    oldImagePath: z.string().nullable().optional(),
  }),
).min(1).max(5);

const QR_FALLBACK_PATH = "membership_qrs.json";

function isMissingTableError(message: string): boolean {
  return /Could not find the table|relation .* does not exist/i.test(message);
}

function defaultQrs(): MembershipQrRow[] {
  return QR_AMOUNTS.map((amount) => ({
    amount,
    image_url: null,
    image_path: null,
    updated_by: null,
    updated_at: "",
  }));
}

async function readFallbackQrs(): Promise<MembershipQrRow[]> {
  const parsed = await readPrivateJson<MembershipQrRow[]>(QR_FALLBACK_PATH, []);
  if (!Array.isArray(parsed) || parsed.length === 0) return defaultQrs();
  const byAmount = new Map<number, MembershipQrRow>();
  for (const r of parsed) byAmount.set(r.amount, r);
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

export async function fetchMembershipQrs(): Promise<MembershipQrRow[]> {
  await requireRole(["admin", "tech", "tech-head"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("membership_qrs")
    .select("*")
    .order("amount", { ascending: false });

  if (error) {
    if (isMissingTableError(error.message)) {
      return readFallbackQrs();
    }
    return defaultQrs();
  }

  const byAmount = new Map<number, MembershipQrRow>();
  for (const row of (data ?? []) as MembershipQrRow[]) {
    byAmount.set(row.amount, row);
  }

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

export async function pushMembershipQrChanges(
  updates: {
    amount: QrAmount;
    imageUrl: string;
    imagePath: string;
    oldImagePath?: string | null;
  }[],
): Promise<MembershipQrRow[]> {
  const profile = await requireRole(["admin", "tech", "tech-head"], { redirectOnFail: false });
  const parsedUpdates = qrUpdateSchema.parse(updates);
  const supabaseBase = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const expectedPrefix = `${supabaseBase}/storage/v1/object/public/event-posters/`;
  for (const u of parsedUpdates) {
    if (!supabaseBase || !u.imageUrl.startsWith(`${expectedPrefix}${u.imagePath}`)) {
      throw new Error("Invalid QR image URL.");
    }
  }
  const supabase = await createClient();

  let usedFallback = false;
  const pathsToDelete: string[] = [];

  for (const item of parsedUpdates) {
    const { data: existingDb } = await supabase
      .from("membership_qrs")
      .select("image_path")
      .eq("amount", item.amount)
      .maybeSingle();

    const { error } = await supabase
      .from("membership_qrs")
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
      QR_FALLBACK_PATH,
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
          const oldPath = prevRow?.image_path ?? null;
          if (oldPath && oldPath !== item.imagePath) {
            obsolete.push(oldPath);
          }
          map.set(item.amount, {
            amount: item.amount,
            image_url: item.imageUrl,
            image_path: item.imagePath,
            updated_by: profile.id,
            updated_at: new Date().toISOString(),
          });
        }
        return {
          next: QR_AMOUNTS.map((a) => map.get(a)!),
          result: obsolete,
        };
      },
    );
    pathsToDelete.push(...oldPathsFromFallback);
  }

  // Delete obsolete QR images only after metadata persistence succeeds
  if (pathsToDelete.length > 0) {
    await supabase.storage.from("event-posters").remove(Array.from(new Set(pathsToDelete)));
  }

  await Promise.all([
    triggerSiteRevalidation("iste"),
    triggerSiteRevalidation("athena"),
  ]);

  return fetchMembershipQrs();
}
