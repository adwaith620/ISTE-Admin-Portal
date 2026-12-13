"use server";

import { requireRole } from "@/lib/auth";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import { QR_AMOUNTS, type MembershipQrRow, type QrAmount } from "@/lib/schemas";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const QR_FALLBACK_PATH = "_portal/membership_qrs.json";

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
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("event-posters")
    .download(QR_FALLBACK_PATH);

  if (error || !data) return defaultQrs();
  try {
    const parsed = JSON.parse(await data.text()) as MembershipQrRow[];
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
  } catch {
    return defaultQrs();
  }
}

async function writeFallbackQrs(rows: MembershipQrRow[]): Promise<void> {
  const admin = createAdminClient();
  const blob = new Blob([JSON.stringify(rows)], { type: "application/json" });
  const { error } = await admin.storage
    .from("event-posters")
    .upload(QR_FALLBACK_PATH, blob, {
      contentType: "application/json",
      upsert: true,
    });
  if (error) throw new Error(error.message);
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
  const supabase = await createClient();

  let usedFallback = false;
  for (const item of updates) {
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

    if (item.oldImagePath && item.oldImagePath !== imagePathOr(item.imagePath)) {
      await supabase.storage.from("event-posters").remove([item.oldImagePath]);
    }
  }

  if (usedFallback) {
    const current = await readFallbackQrs();
    const map = new Map<number, MembershipQrRow>(current.map((r) => [r.amount, r]));
    for (const item of updates) {
      map.set(item.amount, {
        amount: item.amount,
        image_url: item.imageUrl,
        image_path: item.imagePath,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      });
      if (item.oldImagePath && item.oldImagePath !== item.imagePath) {
        await supabase.storage.from("event-posters").remove([item.oldImagePath]);
      }
    }
    await writeFallbackQrs(QR_AMOUNTS.map((a) => map.get(a)!));
  }

  await Promise.all([
    triggerSiteRevalidation("iste"),
    triggerSiteRevalidation("athena"),
  ]);

  return fetchMembershipQrs();
}

function imagePathOr(p: string) {
  return p;
}
