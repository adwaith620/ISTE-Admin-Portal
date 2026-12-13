"use client";

import { useState } from "react";
import { saveMembershipQr } from "@/app/actions/qr";
import { QrCodeIcon, UploadIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import type { MembershipQrRow, ProfileRow, QrAmount } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

export function QrManager({
  profile,
  initialQrs,
}: {
  profile: ProfileRow;
  initialQrs: MembershipQrRow[];
}) {
  const [qrs, setQrs] = useState<MembershipQrRow[]>(initialQrs);
  const [uploadingAmount, setUploadingAmount] = useState<QrAmount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleFileChange(amount: QrAmount, file: File | undefined) {
    if (!file) return;
    setError(null);
    setSuccess(null);

    const isJpg =
      file.type === "image/jpeg" ||
      /\.jpe?g$/i.test(file.name);

    if (!isJpg) {
      setError(`Only .jpg / .jpeg images are accepted for ₹${amount} QR.`);
      return;
    }

    setUploadingAmount(amount);
    try {
      const supabase = createClient();
      const newPath = `qr/${amount}-${crypto.randomUUID()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from("event-posters")
        .upload(newPath, file, { contentType: "image/jpeg", upsert: false });

      if (uploadError) throw new Error(uploadError.message);

      const { data: urlData } = supabase.storage.from("event-posters").getPublicUrl(newPath);
      const existing = qrs.find((q) => q.amount === amount);
      const saved = await saveMembershipQr(
        amount,
        urlData.publicUrl,
        newPath,
        existing?.image_path ?? null,
      );

      setQrs((prev) => prev.map((q) => (q.amount === amount ? saved : q)));
      setSuccess(`Updated ₹${amount} membership QR.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload QR image.");
    } finally {
      setUploadingAmount(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Membership QR Updation
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Update payment QR codes for each membership tier (JPG images only).
          </p>
        </div>

        {error && (
          <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-medium">
            {success}
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {qrs.map((item) => {
            const isUploading = uploadingAmount === item.amount;
            return (
              <article
                key={item.amount}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    ₹{item.amount}
                  </span>
                  <span className="rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 px-2 py-0.5 text-[11px] font-medium">
                    JPG only
                  </span>
                </div>

                <div className="aspect-square w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center overflow-hidden">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={`₹${item.amount} payment QR`}
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-400">
                      <QrCodeIcon className="w-8 h-8" />
                      <span className="text-xs">No QR uploaded</span>
                    </div>
                  )}
                </div>

                <label className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer hover:opacity-90">
                  <UploadIcon className="w-3.5 h-3.5" />
                  <span>{isUploading ? "Uploading..." : item.image_url ? "Replace JPG" : "Upload JPG"}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,image/jpeg"
                    disabled={isUploading}
                    className="sr-only"
                    onChange={(e) => {
                      handleFileChange(item.amount, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
