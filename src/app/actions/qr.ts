"use server";

import { requireRole } from "@/lib/auth";
import { triggerSiteRevalidation } from "@/lib/revalidate";
import { QR_AMOUNTS, type MembershipQrRow, type QrAmount } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export async function fetchMembershipQrs(): Promise<MembershipQrRow[]> {
  await requireRole(["admin", "tech", "finance"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("membership_qrs")
    .select("*")
    .order("amount", { ascending: false });

  if (error) {
    return QR_AMOUNTS.map((amount) => ({
      amount,
      image_url: null,
      image_path: null,
      updated_by: null,
      updated_at: "",
    }));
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
  const profile = await requireRole(["admin", "tech"], { redirectOnFail: false });
  const supabase = await createClient();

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

    if (error) throw new Error(error.message);

    if (item.oldImagePath && item.oldImagePath !== item.imagePath) {
      await supabase.storage.from("event-posters").remove([item.oldImagePath]);
    }
  }

  await Promise.all([
    triggerSiteRevalidation("iste"),
    triggerSiteRevalidation("athena"),
  ]);

  return fetchMembershipQrs();
}
