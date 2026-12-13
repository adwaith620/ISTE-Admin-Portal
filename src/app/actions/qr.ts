"use server";

import { requireRole } from "@/lib/auth";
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
    // Return empty slots if table hasn't been created yet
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

export async function saveMembershipQr(
  amount: QrAmount,
  imageUrl: string,
  imagePath: string,
  oldImagePath?: string | null,
): Promise<MembershipQrRow> {
  const profile = await requireRole(["admin", "tech"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("membership_qrs")
    .upsert(
      {
        amount,
        image_url: imageUrl,
        image_path: imagePath,
        updated_by: profile.id,
      },
      { onConflict: "amount" },
    )
    .select("*")
    .single();

  if (error) throw new Error(error.message);

  if (oldImagePath && oldImagePath !== imagePath) {
    await supabase.storage.from("event-posters").remove([oldImagePath]);
  }

  return data as MembershipQrRow;
}
