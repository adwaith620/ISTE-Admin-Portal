"use client";

import { useMemo, useState } from "react";
import {
  pushExecomPhotoChanges,
  type ExecomMemberPhoto,
  type ExecomSeniority,
} from "@/app/actions/execom-photos";
import { SearchIcon, UploadIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import { compressPosterToWebP } from "@/lib/image";
import type { ProfileRow } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

interface StagedPhoto {
  file: File;
  previewUrl: string;
}

const TABS: { key: ExecomSeniority | "all"; label: string }[] = [
  { key: "senior", label: "Senior Execom" },
  { key: "junior", label: "Junior Execom" },
  { key: "faculty", label: "Faculty" },
  { key: "all", label: "All" },
];

export function ExecomPhotosManager({
  profile,
  initialMembers,
}: {
  profile: ProfileRow;
  initialMembers: ExecomMemberPhoto[];
}) {
  const [members, setMembers] = useState<ExecomMemberPhoto[]>(initialMembers);
  const [activeTab, setActiveTab] = useState<ExecomSeniority | "all">("senior");
  const [search, setSearch] = useState("");
  const [staged, setStaged] = useState<Record<number, StagedPhoto>>({});
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const pendingEntries = Object.entries(staged);
  const pendingCount = pendingEntries.length;

  const counts = useMemo(
    () => ({
      senior: members.filter((m) => m.seniority === "senior").length,
      junior: members.filter((m) => m.seniority === "junior").length,
      faculty: members.filter((m) => m.seniority === "faculty").length,
      all: members.length,
    }),
    [members],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchesTab = activeTab === "all" || m.seniority === activeTab;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [members, activeTab, search]);

  function handleStageFile(id: number, file: File | undefined) {
    if (!file) return;
    setError(null);
    setSuccess(null);

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    const prev = staged[id];
    if (prev) URL.revokeObjectURL(prev.previewUrl);

    const previewUrl = URL.createObjectURL(file);
    setStaged((curr) => ({ ...curr, [id]: { file, previewUrl } }));
  }

  function handleDiscard(id: number) {
    const prev = staged[id];
    if (prev) URL.revokeObjectURL(prev.previewUrl);
    setStaged((curr) => {
      const next = { ...curr };
      delete next[id];
      return next;
    });
  }

  async function handlePushChanges() {
    if (pendingCount === 0) return;
    setError(null);
    setSuccess(null);
    setPushing(true);

    try {
      const supabase = createClient();
      const uploaded = await Promise.all(
        pendingEntries.map(async ([idKey, item]) => {
          const id = Number(idKey);
          const webpBlob = await compressPosterToWebP(item.file, 800);
          const newPath = `execom/${id}-${crypto.randomUUID()}.webp`;

          const { error: uploadError } = await supabase.storage
            .from("event-posters")
            .upload(newPath, webpBlob, { contentType: "image/webp", upsert: false });

          if (uploadError) throw new Error(uploadError.message);

          const { data: urlData } = supabase.storage
            .from("event-posters")
            .getPublicUrl(newPath);

          return {
            id,
            imageUrl: urlData.publicUrl,
            imagePath: newPath,
          };
        }),
      );

      const updated = await pushExecomPhotoChanges(uploaded);
      for (const [, item] of pendingEntries) {
        URL.revokeObjectURL(item.previewUrl);
      }
      setStaged({});
      setMembers(updated);
      setSuccess(
        `Updated ${uploaded.length} execom photo${uploaded.length > 1 ? "s" : ""} on the portal.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to push photo changes.");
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
              Execom Photos
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Manage Senior and Junior Execom member photos for the ISTE website.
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

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800">
          <nav aria-label="Execom seniority tabs" className="flex items-center gap-5 overflow-x-auto">
            {TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`shrink-0 inline-flex items-center gap-2 pb-2.5 border-b-2 text-sm font-medium transition-colors ${
                    active
                      ? "border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100"
                      : "border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 text-xs tabular-nums ${
                      active
                        ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                        : "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="relative w-full sm:w-64 pb-2 sm:pb-2.5">
            <SearchIcon className="w-4 h-4 text-zinc-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or position..."
              aria-label="Search execom members"
              className="w-full h-9 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-8 pr-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
            />
          </div>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((member) => {
            const pending = staged[member.id];
            const displayUrl = pending?.previewUrl ?? member.imageUrl;

            return (
              <article
                key={member.id}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col"
              >
                <div className="relative aspect-square w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <img
                    src={displayUrl}
                    alt={`${member.name} — ${member.position}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 rounded bg-zinc-950/75 backdrop-blur-sm text-white px-2 py-0.5 text-[10px] font-medium uppercase">
                    {member.seniority}
                  </span>
                  {pending && (
                    <span className="absolute top-2 right-2 rounded bg-amber-500 text-zinc-950 px-2 py-0.5 text-[10px] font-semibold">
                      Pending Push
                    </span>
                  )}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                      {member.name}
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {member.position}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                      <UploadIcon className="w-3.5 h-3.5" />
                      <span>{pending ? "Change" : "Change Photo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={pushing}
                        className="sr-only"
                        onChange={(e) => {
                          handleStageFile(member.id, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    {pending && (
                      <button
                        type="button"
                        disabled={pushing}
                        onClick={() => handleDiscard(member.id)}
                        className="h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Discard
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
}
