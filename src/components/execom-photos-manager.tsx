"use client";

import { useMemo, useState } from "react";
import {
  addExecomMember,
  cleanupUnreferencedExecomUploads,
  deleteExecomMember,
  pushExecomPhotoChanges,
  setExecomMemberActive,
  updateExecomMember,
} from "@/app/actions/execom-photos";
import {
  CloseIcon,
  EditIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import {
  DEFAULT_EXECOM_YEAR,
  EXECOM_POSITIONS,
  EXECOM_SENIORITIES,
  EXECOM_TABS,
  STORAGE_BUCKETS,
  type ExecomSeniority,
} from "@/lib/constants";
import { compressPosterToWebP, verifyPublicImageAccessible } from "@/lib/image";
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

/** Manages Execom member photos, metadata, ordering, and tenure archival backed by Supabase. */
export function ExecomPhotosManager({
  profile,
  initialMembers,
}: {
  profile: ProfileRow;
  initialMembers: ExecomMemberRow[];
}) {
  const [members, setMembers] = useState<ExecomMemberRow[]>(initialMembers);
  const [activeTab, setActiveTab] = useState<ExecomSeniority | "all">("senior");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [staged, setStaged] = useState<Record<number, StagedPhoto>>({});
  const [pushing, setPushing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Shared Add / Edit Member modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<ExecomMemberRow | null>(null);
  const [formName, setFormName] = useState("");
  const [formSeniority, setFormSeniority] = useState<ExecomSeniority>("junior");
  const [formPosition, setFormPosition] = useState(
    () => EXECOM_POSITIONS.find((p) => p.seniority === "junior")?.label ?? "",
  );
  const [formYear, setFormYear] = useState(DEFAULT_EXECOM_YEAR);
  const [formOrder, setFormOrder] = useState("0");
  const [formActive, setFormActive] = useState(true);
  const [newPhoto, setNewPhoto] = useState<StagedPhoto | null>(null);
  const [saving, setSaving] = useState(false);

  const pendingEntries = Object.entries(staged);
  const pendingCount = pendingEntries.length;

  const availableYears = useMemo(() => {
    const years = Array.from(
      new Set(members.map((m) => m.academic_year || DEFAULT_EXECOM_YEAR)),
    ).sort((a, b) => b.localeCompare(a));
    return years;
  }, [members]);

  const scopedMembers = useMemo(() => {
    return members.filter((m) => {
      const isAct = m.is_active !== false;
      const matchesStatus =
        statusFilter === "all" || (statusFilter === "active" ? isAct : !isAct);
      const matchesYear =
        yearFilter === "all" || (m.academic_year || DEFAULT_EXECOM_YEAR) === yearFilter;
      return matchesStatus && matchesYear;
    });
  }, [members, statusFilter, yearFilter]);

  const counts = useMemo(
    () => ({
      senior: scopedMembers.filter((m) => m.seniority === "senior").length,
      junior: scopedMembers.filter((m) => m.seniority === "junior").length,
      faculty: scopedMembers.filter((m) => m.seniority === "faculty").length,
      all: scopedMembers.length,
    }),
    [scopedMembers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedMembers.filter((m) => {
      const matchesTab = activeTab === "all" || m.seniority === activeTab;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [scopedMembers, activeTab, search]);

  const positionsForSeniority = useMemo(
    () => EXECOM_POSITIONS.filter((p) => p.seniority === formSeniority),
    [formSeniority],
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
    const uploadedPaths: string[] = [];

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
          uploadedPaths.push(newPath);

          const { data: urlData } = supabase.storage
            .from(STORAGE_BUCKETS.publicMedia)
            .getPublicUrl(newPath);

          await verifyPublicImageAccessible(urlData.publicUrl, "image/webp");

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
      let message = err instanceof Error ? err.message : "Failed to push photo changes.";
      if (uploadedPaths.length > 0) {
        try {
          const cleanup = await cleanupUnreferencedExecomUploads(uploadedPaths);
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

  function openAddModal() {
    setError(null);
    setSuccess(null);
    setEditingMember(null);
    setFormName("");
    setFormSeniority("junior");
    setFormPosition(EXECOM_POSITIONS.find((p) => p.seniority === "junior")?.label ?? "");
    setFormYear(yearFilter !== "all" ? yearFilter : DEFAULT_EXECOM_YEAR);
    setFormOrder("0");
    setFormActive(true);
    if (newPhoto) URL.revokeObjectURL(newPhoto.previewUrl);
    setNewPhoto(null);
    setModalOpen(true);
  }

  function openEditModal(member: ExecomMemberRow) {
    setError(null);
    setSuccess(null);
    setEditingMember(member);
    setFormName(member.name);
    setFormSeniority(member.seniority);
    setFormPosition(member.position);
    setFormYear(member.academic_year || DEFAULT_EXECOM_YEAR);
    setFormOrder(String(member.display_order ?? 0));
    setFormActive(member.is_active !== false);
    if (newPhoto) URL.revokeObjectURL(newPhoto.previewUrl);
    setNewPhoto(null);
    setModalOpen(true);
  }

  /** Updates seniority selection and picks its default position option. */
  function handleSeniorityChange(nextSeniority: ExecomSeniority) {
    setFormSeniority(nextSeniority);
    const matchesCurrent = EXECOM_POSITIONS.some(
      (p) => p.seniority === nextSeniority && p.label === formPosition,
    );
    if (!matchesCurrent) {
      const first = EXECOM_POSITIONS.find((p) => p.seniority === nextSeniority);
      if (first) setFormPosition(first.label);
    }
  }

  /** Closes the Add/Edit Member modal and revokes any preview URL. */
  function handleCloseModal() {
    if (saving) return;
    if (newPhoto) URL.revokeObjectURL(newPhoto.previewUrl);
    setNewPhoto(null);
    setEditingMember(null);
    setModalOpen(false);
  }

  /** Saves either a new member (with photo upload) or edits an existing member's details. */
  async function handleSubmitMember(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedName = formName.trim();
    const parsedOrder = Number.parseInt(formOrder, 10);
    const displayOrder = Number.isFinite(parsedOrder) && parsedOrder >= 0 ? parsedOrder : 0;

    if (!trimmedName || !formPosition) {
      setError("Name and position are required.");
      return;
    }

    if (editingMember) {
      setSaving(true);
      try {
        const updated = await updateExecomMember({
          id: editingMember.id,
          name: trimmedName.toUpperCase(),
          position: formPosition,
          seniority: formSeniority,
          academic_year: formYear.trim() || DEFAULT_EXECOM_YEAR,
          is_active: formActive,
          display_order: displayOrder,
        });
        setMembers((prev) =>
          prev
            .map((m) => (m.id === updated.id ? updated : m))
            .sort((a, b) => {
              const activeDiff = Number(a.is_active === false) - Number(b.is_active === false);
              if (activeDiff !== 0) return activeDiff;
              const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
              return orderDiff !== 0 ? orderDiff : a.id - b.id;
            }),
        );
        setModalOpen(false);
        setEditingMember(null);
        setSuccess(`Updated ${updated.name}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to update execom member.");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!newPhoto) {
      setError("Please select a photo for the new Execom member.");
      return;
    }

    setSaving(true);
    let uploadedPath: string | null = null;
    try {
      const supabase = createClient();
      const webpBlob = await compressPosterToWebP(newPhoto.file, 800);
      const imagePath = `execom/${crypto.randomUUID()}.webp`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKETS.publicMedia)
        .upload(imagePath, webpBlob, { contentType: "image/webp", upsert: false });

      if (uploadError) throw new Error(uploadError.message);
      uploadedPath = imagePath;

      const { data: urlData } = supabase.storage
        .from(STORAGE_BUCKETS.publicMedia)
        .getPublicUrl(imagePath);

      await verifyPublicImageAccessible(urlData.publicUrl, "image/webp");

      const created = await addExecomMember({
        name: trimmedName.toUpperCase(),
        position: formPosition,
        seniority: formSeniority,
        academic_year: formYear.trim() || DEFAULT_EXECOM_YEAR,
        is_active: formActive,
        display_order: displayOrder,
        imageUrl: urlData.publicUrl,
        imagePath,
      });

      URL.revokeObjectURL(newPhoto.previewUrl);
      setNewPhoto(null);
      setModalOpen(false);
      setMembers((prev) => [...prev, created]);
      setActiveTab(created.seniority);
      setSuccess(`Added ${created.name} (${created.position}).`);
    } catch (err) {
      let message = err instanceof Error ? err.message : "Failed to add execom member.";
      if (uploadedPath) {
        try {
          const cleanup = await cleanupUnreferencedExecomUploads([uploadedPath]);
          if (cleanup.retained.length > 0) {
            message = `${message} (Member appears saved; refresh to verify.)`;
          }
        } catch {
          message = `${message} Cleanup verification failed; refresh before retrying.`;
        }
      }
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  /** Soft-archives or restores an Execom member without deleting historical data or photos. */
  async function handleToggleArchive(member: ExecomMemberRow) {
    const nextActive = member.is_active === false;
    setError(null);
    setSuccess(null);
    setBusyId(member.id);
    try {
      const updated = await setExecomMemberActive(member.id, nextActive);
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setSuccess(
        nextActive
          ? `Restored ${member.name} to the active roster.`
          : `Archived ${member.name}. History and photo preserved.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update archive status.");
    } finally {
      setBusyId(null);
    }
  }

  /** Deletes an Execom member row (shared photos are protected server-side). */
  async function handleDeleteMember(member: ExecomMemberRow) {
    if (
      !window.confirm(
        `Permanently delete ${member.name} (${member.position})? Consider archiving instead to keep tenure history. Shared photos used by other rows are preserved.`,
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    setBusyId(member.id);

    try {
      await deleteExecomMember(member.id);
      handleDiscard(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setSuccess(`Deleted ${member.name} from Execom.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete execom member.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Execom Members &amp; Photos
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Manage active roster, ordering, historical archives, and portraits.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openAddModal}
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
                ? "Pushing..."
                : pendingCount > 0
                  ? `Push Photos (${pendingCount})`
                  : "Push Photos"}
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

        {/* Tenure filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Member status filter"
            className="inline-flex rounded-md bg-zinc-200/70 dark:bg-zinc-800 p-0.5"
          >
            {(["active", "archived", "all"] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1 rounded text-xs font-medium capitalize ${
                  statusFilter === key
                    ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                    : "text-zinc-600 dark:text-zinc-400"
                }`}
              >
                {key}
              </button>
            ))}
          </div>

          {availableYears.length > 1 && (
            <select
              aria-label="Filter by academic year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="h-8 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">All years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}
        </div>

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
            No Execom members match the current filters.
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((member) => {
              const pending = staged[member.id];
              const displayUrl = pending?.previewUrl ?? member.image_url;
              const isBusy = busyId === member.id;
              const isArchived = member.is_active === false;

              return (
                <article
                  key={member.id}
                  className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col ${
                    isArchived ? "opacity-75" : ""
                  }`}
                >
                  <div className="relative aspect-square w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <img
                      src={displayUrl}
                      alt={`${member.name} — ${member.position}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-top"
                    />
                    <span className="absolute top-2 left-2 rounded bg-zinc-950/80 text-white px-2 py-0.5 text-[10px] font-medium uppercase">
                      {member.seniority}
                    </span>
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      {isArchived && (
                        <span className="rounded bg-zinc-900/85 text-zinc-100 px-2 py-0.5 text-[10px] font-medium">
                          Archived
                        </span>
                      )}
                      {pending && (
                        <span className="rounded bg-amber-500 text-zinc-950 px-2 py-0.5 text-[10px] font-semibold">
                          Pending
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {member.name}
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {member.position}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                        {member.academic_year || DEFAULT_EXECOM_YEAR}
                        {(member.display_order ?? 0) > 0 ? ` · #${member.display_order}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <label className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800">
                          <UploadIcon className="w-3.5 h-3.5" />
                          <span>{pending ? "Change" : "Photo"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={pushing || isBusy}
                            className="sr-only"
                            onChange={(e) => {
                              handleStageFile(member.id, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          disabled={pushing || isBusy}
                          onClick={() => openEditModal(member)}
                          aria-label={`Edit ${member.name}`}
                          className="h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {pending ? (
                          <button
                            type="button"
                            disabled={pushing || isBusy}
                            onClick={() => handleDiscard(member.id)}
                            className="flex-1 h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            Discard photo
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={pushing || isBusy}
                            onClick={() => handleToggleArchive(member)}
                            className="flex-1 h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                          >
                            {isArchived ? "Restore" : "Archive"}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={pushing || isBusy}
                          onClick={() => handleDeleteMember(member)}
                          aria-label={`Delete ${member.name}`}
                          className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 shrink-0"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="execom-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
          className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center sm:p-6"
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-xl sm:rounded-lg shadow-xl overflow-hidden">
            <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 id="execom-modal-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {editingMember ? "Edit Execom Member" : "Add Execom Member"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={handleCloseModal}
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </header>

            <form onSubmit={handleSubmitMember} className="p-5 flex flex-col gap-4 max-h-[85dvh] overflow-y-auto">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="execom-name" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Member Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="execom-name"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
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
                    value={formSeniority}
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
                    value={formPosition}
                    onChange={(e) => setFormPosition(e.target.value)}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="execom-year" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Academic Year
                  </label>
                  <input
                    id="execom-year"
                    type="text"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    placeholder="2026-27"
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="execom-order" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Display Order
                  </label>
                  <input
                    id="execom-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={formOrder}
                    onChange={(e) => setFormOrder(e.target.value)}
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-8">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                />
                <span>Active on public website (uncheck to archive)</span>
              </label>

              {!editingMember && (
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
                      disabled={saving}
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
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleCloseModal}
                  className="h-9 px-4 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-700 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingMember ? "Save changes" : "Add Member"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
