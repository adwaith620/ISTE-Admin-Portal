"use client";

import { useMemo, useState } from "react";
import {
  addExecomMember,
  deleteExecomMember,
  pushExecomPhotoChanges,
} from "@/app/actions/execom-photos";
import { CloseIcon, PlusIcon, SearchIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import {
  EXECOM_POSITIONS,
  EXECOM_SENIORITIES,
  EXECOM_TABS,
  STORAGE_BUCKETS,
  type ExecomSeniority,
} from "@/lib/constants";
import { compressPosterToWebP } from "@/lib/image";
import type { ExecomMemberRow, ProfileRow } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

interface StagedPhoto {
  file: File;
  previewUrl: string;
}

const SENIORITY_LABELS: Record<ExecomSeniority, string> = {
  senior: "Senior Execom",
  junior: "Junior Execom",
  faculty: "Faculty",
};

/** Manages Execom member photos, additions, and deletions backed by Supabase. */
export function ExecomPhotosManager({
  profile,
  initialMembers,
}: {
  profile: ProfileRow;
  initialMembers: ExecomMemberRow[];
}) {
  const [members, setMembers] = useState<ExecomMemberRow[]>(initialMembers);
  const [activeTab, setActiveTab] = useState<ExecomSeniority | "all">("senior");
  const [search, setSearch] = useState("");
  const [staged, setStaged] = useState<Record<number, StagedPhoto>>({});
  const [pushing, setPushing] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add Execom member modal state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSeniority, setNewSeniority] = useState<ExecomSeniority>("junior");
  const [newPosition, setNewPosition] = useState(
    () => EXECOM_POSITIONS.find((p) => p.seniority === "junior")?.label ?? "",
  );
  const [newPhoto, setNewPhoto] = useState<StagedPhoto | null>(null);
  const [adding, setAdding] = useState(false);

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

  const positionsForSeniority = useMemo(
    () => EXECOM_POSITIONS.filter((p) => p.seniority === newSeniority),
    [newSeniority],
  );

  /** Stages a replacement image file locally for an existing Execom member. */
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

  /** Discards a locally staged photo replacement for a member. */
  function handleDiscard(id: number) {
    const prev = staged[id];
    if (prev) URL.revokeObjectURL(prev.previewUrl);
    setStaged((curr) => {
      const next = { ...curr };
      delete next[id];
      return next;
    });
  }

  /** Uploads all staged photo replacements to Supabase Storage and persists metadata. */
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
            .from(STORAGE_BUCKETS.publicMedia)
            .upload(newPath, webpBlob, { contentType: "image/webp", upsert: false });

          if (uploadError) throw new Error(uploadError.message);

          const { data: urlData } = supabase.storage
            .from(STORAGE_BUCKETS.publicMedia)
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

  /** Updates seniority selection and picks its default position option. */
  function handleSeniorityChange(nextSeniority: ExecomSeniority) {
    setNewSeniority(nextSeniority);
    const first = EXECOM_POSITIONS.find((p) => p.seniority === nextSeniority);
    if (first) setNewPosition(first.label);
  }

  /** Closes the Add Member modal and revokes any preview URL. */
  function handleCloseAddModal() {
    if (adding) return;
    if (newPhoto) URL.revokeObjectURL(newPhoto.previewUrl);
    setNewName("");
    setNewPhoto(null);
    setAddOpen(false);
  }

  /** Uploads a new Execom member's photo and creates their database record. */
  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!newName.trim() || !newPosition) {
      setError("Name and position are required.");
      return;
    }
    if (!newPhoto) {
      setError("Please select a photo for the new Execom member.");
      return;
    }

    setAdding(true);
    try {
      const supabase = createClient();
      const webpBlob = await compressPosterToWebP(newPhoto.file, 800);
      const imagePath = `execom/${crypto.randomUUID()}.webp`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKETS.publicMedia)
        .upload(imagePath, webpBlob, { contentType: "image/webp", upsert: false });

      if (uploadError) throw new Error(uploadError.message);

      const { data: urlData } = supabase.storage
        .from(STORAGE_BUCKETS.publicMedia)
        .getPublicUrl(imagePath);

      const created = await addExecomMember({
        name: newName.trim().toUpperCase(),
        position: newPosition,
        seniority: newSeniority,
        imageUrl: urlData.publicUrl,
        imagePath,
      });

      URL.revokeObjectURL(newPhoto.previewUrl);
      setNewName("");
      setNewPhoto(null);
      setAddOpen(false);
      setMembers((prev) => [...prev, created]);
      setActiveTab(created.seniority);
      setSuccess(`Added ${created.name} (${created.position}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add execom member.");
    } finally {
      setAdding(false);
    }
  }

  /** Deletes an Execom member from Supabase and cleans up staged preview state. */
  async function handleDeleteMember(member: ExecomMemberRow) {
    if (!window.confirm(`Delete ${member.name} (${member.position})? This cannot be undone.`)) {
      return;
    }
    setError(null);
    setSuccess(null);
    setDeletingId(member.id);

    try {
      await deleteExecomMember(member.id);
      handleDiscard(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setSuccess(`Removed ${member.name} from Execom.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete execom member.");
    } finally {
      setDeletingId(null);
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
              Manage Execom members, positions, and photos stored in Supabase.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccess(null);
                setAddOpen(true);
              }}
              className="h-9 px-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Add Member</span>
            </button>

            <button
              type="button"
              disabled={pendingCount === 0 || pushing}
              onClick={handlePushChanges}
              className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-40"
            >
              {pushing
                ? "Pushing changes..."
                : pendingCount > 0
                  ? `Push Changes (${pendingCount})`
                  : "Push Changes"}
            </button>
          </div>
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
            {EXECOM_TABS.map((tab) => {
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

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-14 px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No Execom members found.
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((member) => {
              const pending = staged[member.id];
              const displayUrl = pending?.previewUrl ?? member.image_url;
              const isDeleting = deletingId === member.id;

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
                          disabled={pushing || isDeleting}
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
                          disabled={pushing || isDeleting}
                          onClick={() => handleDiscard(member.id)}
                          className="h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          Discard
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={pushing || isDeleting}
                        onClick={() => handleDeleteMember(member)}
                        aria-label={`Delete ${member.name}`}
                        className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 shrink-0"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {addOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-execom-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseAddModal();
          }}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center sm:p-6"
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-xl sm:rounded-lg shadow-xl overflow-hidden">
            <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 id="add-execom-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Add Execom Member
              </h2>
              <button
                type="button"
                disabled={adding}
                onClick={handleCloseAddModal}
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </header>

            <form onSubmit={handleAddMember} className="p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="execom-name" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Member Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="execom-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. ARJUN MENON"
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="execom-seniority" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Category
                  </label>
                  <select
                    id="execom-seniority"
                    value={newSeniority}
                    onChange={(e) => handleSeniorityChange(e.target.value as ExecomSeniority)}
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  >
                    {EXECOM_SENIORITIES.map((s) => (
                      <option key={s} value={s}>
                        {SENIORITY_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="execom-position" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Position <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="execom-position"
                    value={newPosition}
                    onChange={(e) => setNewPosition(e.target.value)}
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  >
                    {positionsForSeniority.map((pos) => (
                      <option key={pos.label} value={pos.label}>
                        {pos.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Member Photo <span className="text-red-500">*</span>
                </span>
                <label className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-4 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-900">
                  {newPhoto ? (
                    <img
                      src={newPhoto.previewUrl}
                      alt="Selected preview"
                      className="w-28 h-28 rounded-md object-cover border border-zinc-200 dark:border-zinc-800"
                    />
                  ) : (
                    <UploadIcon className="w-5 h-5 text-zinc-400" />
                  )}
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {newPhoto ? "Change selected photo" : "Select photo (auto-compressed to WebP)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={adding}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith("image/")) {
                        setError("Please select a valid image file.");
                        return;
                      }
                      if (newPhoto) URL.revokeObjectURL(newPhoto.previewUrl);
                      setNewPhoto({ file, previewUrl: URL.createObjectURL(file) });
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={adding}
                  onClick={handleCloseAddModal}
                  className="h-9 px-4 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-700 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {adding ? "Adding..." : "Add Member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
