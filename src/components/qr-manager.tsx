"use client";

import { useState } from "react";
import { cleanupUnreferencedQrUploads, pushMembershipQrChanges } from "@/app/actions/qr";
import { QrCodeIcon, UploadIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { verifyPublicImageAccessible } from "@/lib/image";
import type { MembershipQrRow, ProfileRow, QrAmount } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

interface StagedQr {
  file: File;
  previewUrl: string;
}

export function QrManager({
  profile,
  initialQrs,
}: {
  profile: ProfileRow;
  initialQrs: MembershipQrRow[];
}) {
  const [qrs, setQrs] = useState<MembershipQrRow[]>(initialQrs);
  const [staged, setStaged] = useState<Partial<Record<QrAmount, StagedQr>>>({});
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const pendingEntries = Object.entries(staged) as [string, StagedQr][];
  const pendingCount = pendingEntries.length;

  function handleFileStage(amount: QrAmount, file: File | undefined) {
    if (!file) return;
    setError(null);
    setSuccess(null);

    const isJpg = file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name);
    if (!isJpg) {
      setError(`Only .jpg / .jpeg images are accepted for ₹${amount} QR.`);
      return;
    }

    const previous = staged[amount];
    if (previous) URL.revokeObjectURL(previous.previewUrl);

    const previewUrl = URL.createObjectURL(file);
    setStaged((prev) => ({ ...prev, [amount]: { file, previewUrl } }));
  }

  function handleDiscard(amount: QrAmount) {
    const existing = staged[amount];
    if (existing) URL.revokeObjectURL(existing.previewUrl);
    setStaged((prev) => {
      const next = { ...prev };
      delete next[amount];
      return next;
    });
  }

  async function handlePushChanges() {
    if (pendingCount === 0) return;
    setError(null);
    setSuccess(null);
    setPushing(true);
    const uploadedPaths: string[] = [];

    try {
      const supabase = createClient();
      const uploaded: {
        amount: QrAmount;
        imageUrl: string;
        imagePath: string;
      }[] = [];

      for (const [amountKey, item] of pendingEntries) {
        const amount = Number(amountKey) as QrAmount;
        const newPath = `qr/${amount}-${crypto.randomUUID()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from(STORAGE_BUCKETS.publicMedia)
          .upload(newPath, item.file, { contentType: "image/jpeg", upsert: false });

        if (uploadError) throw new Error(uploadError.message);
        uploadedPaths.push(newPath);

        const { data: urlData } = supabase.storage.from(STORAGE_BUCKETS.publicMedia).getPublicUrl(newPath);
        try {
          await verifyPublicImageAccessible(urlData.publicUrl, "image/jpeg");
        } catch (verifyErr) {
          await supabase.storage.from(STORAGE_BUCKETS.publicMedia).remove([newPath]);
          throw verifyErr;
        }

        uploaded.push({
          amount,
          imageUrl: urlData.publicUrl,
          imagePath: newPath,
        });
      }

      const updatedQrs = await pushMembershipQrChanges(uploaded);
      for (const [, item] of pendingEntries) {
        URL.revokeObjectURL(item.previewUrl);
      }
      setStaged({});
      setQrs(updatedQrs);
      setSuccess(`Pushed ${uploaded.length} QR update${uploaded.length > 1 ? "s" : ""} to the live website.`);
    } catch (err) {
      let message = err instanceof Error ? err.message : "Failed to push QR changes.";
      if (uploadedPaths.length > 0) {
        try {
          const cleanup = await cleanupUnreferencedQrUploads(uploadedPaths);
          if (cleanup.retained.length > 0) {
            message = `${message} (${cleanup.retained.length} upload${cleanup.retained.length > 1 ? "s" : ""} already saved and kept.)`;
          }
        } catch {
          message = `${message} Cleanup verification failed; refresh before retrying.`;
        }
      }
      setError(message);
    } finally {
      setPushing(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Membership QR Updation
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              View current active QRs, stage JPG replacements, and click Push Changes to update the live website.
            </p>
          </div>

          <button
            type="button"
            disabled={pendingCount === 0 || pushing}
            onClick={handlePushChanges}
            className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-40 shrink-0"
          >
            {pushing
              ? "Pushing changes..."
              : pendingCount > 0
                ? `Push Changes (${pendingCount})`
                : "Push Changes"}
          </button>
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
            const pending = staged[item.amount];
            const displayUrl = pending?.previewUrl ?? item.image_url;

            return (
              <article
                key={item.amount}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    ₹{item.amount}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {pending ? (
                      <span className="rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-medium">
                        Pending Push
                      </span>
                    ) : item.image_url ? (
                      <span className="rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] font-medium">
                        Active QR
                      </span>
                    ) : (
                      <span className="rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 px-2 py-0.5 text-[11px] font-medium">
                        Not Set
                      </span>
                    )}
                  </div>
                </div>

                <div className="aspect-square w-full rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center overflow-hidden">
                  {displayUrl ? (
                    <img
                      src={displayUrl}
                      alt={`₹${item.amount} payment QR`}
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-zinc-400">
                      <QrCodeIcon className="w-8 h-8" />
                      <span className="text-xs">No active QR</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex-1 h-9 inline-flex items-center justify-center gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    <UploadIcon className="w-3.5 h-3.5" />
                    <span>{pending ? "Change JPG" : item.image_url ? "Select New JPG" : "Select JPG"}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,image/jpeg"
                      disabled={pushing}
                      className="sr-only"
                      onChange={(e) => {
                        handleFileStage(item.amount, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>

                  {pending && (
                    <button
                      type="button"
                      disabled={pushing}
                      onClick={() => handleDiscard(item.amount)}
                      className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Discard
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
