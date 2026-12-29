"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDateInput, formatEventDateTime, parseEventDateTime } from "@/components/date-time-picker";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, ImageIcon, PlusIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { useDeleteEvent, useSaveEvent } from "@/hooks/use-events";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { compressPosterToWebP, verifyPublicImageAccessible } from "@/lib/image";
import {
  eventFormSchema,
  formatRegFee,
  type EventPoster,
  type EventRow,
  type EventStatus,
} from "@/lib/schemas";
import { SITE_CONFIG, type SiteKey } from "@/lib/site-config";
import { createClient } from "@/lib/supabase/client";

interface CoordinatorEntry {
  name: string;
  phone: string;
}

function parseCoordinator(raw: string): CoordinatorEntry {
  const trimmed = raw.trim();
  if (!trimmed) return { name: "", phone: "" };
  const sepIndex = trimmed.indexOf(":");
  if (sepIndex === -1) return { name: trimmed, phone: "" };
  return {
    name: trimmed.slice(0, sepIndex).trim(),
    phone: trimmed.slice(sepIndex + 1).trim(),
  };
}

function serializeCoordinator(entry: CoordinatorEntry): string {
  const name = entry.name.trim();
  const phone = entry.phone.trim();
  if (!name && !phone) return "";
  if (name && phone) return `${name}: ${phone}`;
  return name || phone;
}

interface EventFormModalProps {
  site: SiteKey;
  event: EventRow | null;
  defaultStatus: EventStatus;
  onClose: () => void;
}

function getInitialPosters(event: EventRow | null): EventPoster[] {
  if (!event) return [];
  if (event.posters && event.posters.length > 0) return event.posters;
  if (event.poster_url) {
    return [{ url: event.poster_url, path: event.poster_path ?? "", label: "" }];
  }
  return [];
}

export function EventFormModal({ site, event, defaultStatus, onClose }: EventFormModalProps) {
  const isEditing = Boolean(event);
  const saveMutation = useSaveEvent(site);
  const deleteMutation = useDeleteEvent(site);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialDT = parseEventDateTime(event?.event_date ?? "");

  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [slug, setSlug] = useState(event?.slug ?? "");
  const [dateStr, setDateStr] = useState(initialDT.dateStr);
  const [hour, setHour] = useState(initialDT.hour);
  const [minute, setMinute] = useState(initialDT.minute);
  const [period, setPeriod] = useState<"AM" | "PM">(initialDT.period);
  const [venue, setVenue] = useState(event?.venue ?? "");
  const [regFee, setRegFee] = useState(event?.reg_fee ?? "");
  const [regDeadline, setRegDeadline] = useState(event?.reg_deadline ?? "");
  const [isPublished, setIsPublished] = useState<boolean>(event?.is_published ?? true);
  const [showOnIste, setShowOnIste] = useState<boolean>(event?.show_on_iste ?? false);
  const [displayOrder, setDisplayOrder] = useState<string>(String(event?.display_order ?? 0));
  const [registrationOpen, setRegistrationOpen] = useState<boolean>(
    event?.registration_open ?? false,
  );
  const [registrationLink, setRegistrationLink] = useState(event?.registration_link ?? "");
  const [coordinators, setCoordinators] = useState<CoordinatorEntry[]>(() =>
    event?.program_coordinators && event.program_coordinators.length > 0
      ? event.program_coordinators.map(parseCoordinator)
      : [{ name: "", phone: "" }],
  );
  const [status, setStatus] = useState<EventStatus>(event?.status ?? defaultStatus);
  const [posters, setPosters] = useState<EventPoster[]>(() => getInitialPosters(event));

  const initialPathsRef = useRef<Set<string>>(
    new Set(getInitialPosters(event).map((p) => p.path).filter(Boolean)),
  );
  const sessionUploadedPathsRef = useRef<string[]>([]);
  const [removedOriginalPaths, setRemovedOriginalPaths] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBusy = saveMutation.isPending || deleteMutation.isPending || uploading;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isBusy) handleCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBusy]);

  async function handleCancel() {
    if (isBusy) return;
    const unsaved = sessionUploadedPathsRef.current.filter(
      (p) => !initialPathsRef.current.has(p),
    );
    if (unsaved.length > 0) {
      const supabase = createClient();
      await supabase.storage.from(STORAGE_BUCKETS.publicMedia).remove(unsaved);
    }
    onClose();
  }

  async function handleFilesSelect(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      setError("Please select valid image files.");
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const supabase = createClient();
      const folder = SITE_CONFIG[site].storageFolder;

      const uploaded = await Promise.all(
        files.map(async (file) => {
          const webpBlob = await compressPosterToWebP(file, 1600);
          const newPath = `${folder}/${crypto.randomUUID()}.webp`;

          const { error: uploadError } = await supabase.storage
            .from(STORAGE_BUCKETS.publicMedia)
            .upload(newPath, webpBlob, { contentType: "image/webp", upsert: false });

          if (uploadError) throw new Error(uploadError.message);

          sessionUploadedPathsRef.current.push(newPath);
          const { data: urlData } = supabase.storage.from(STORAGE_BUCKETS.publicMedia).getPublicUrl(newPath);
          try {
            await verifyPublicImageAccessible(urlData.publicUrl, "image/webp");
          } catch (verifyErr) {
            await supabase.storage.from(STORAGE_BUCKETS.publicMedia).remove([newPath]);
            sessionUploadedPathsRef.current = sessionUploadedPathsRef.current.filter((p) => p !== newPath);
            throw verifyErr;
          }
          return { url: urlData.publicUrl, path: newPath, label: "" } satisfies EventPoster;
        }),
      );

      setPosters((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload images.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemovePoster(index: number) {
    const target = posters[index];
    if (!target) return;

    setPosters((prev) => prev.filter((_, i) => i !== index));

    if (target.path) {
      if (initialPathsRef.current.has(target.path)) {
        setRemovedOriginalPaths((prev) => [...prev, target.path]);
      } else {
        const supabase = createClient();
        await supabase.storage.from(STORAGE_BUCKETS.publicMedia).remove([target.path]);
        sessionUploadedPathsRef.current = sessionUploadedPathsRef.current.filter(
          (p) => p !== target.path,
        );
      }
    }
  }

  function handleMovePoster(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= posters.length) return;
    setPosters((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  }

  function handleLabelChange(index: number, label: string) {
    setPosters((prev) => prev.map((p, i) => (i === index ? { ...p, label } : p)));
  }

  function handleCoordinatorChange(index: number, field: keyof CoordinatorEntry, val: string) {
    setCoordinators((prev) => prev.map((c, i) => (i === index ? { ...c, [field]: val } : c)));
  }

  function handleAddCoordinator() {
    setCoordinators((prev) => [...prev, { name: "", phone: "" }]);
  }

  function handleRemoveCoordinator(index: number) {
    setCoordinators((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [{ name: "", phone: "" }];
    });
  }

  async function handleDelete() {
    if (!event) return;
    if (!window.confirm(`Delete "${event.title}"? This also removes all uploaded images.`)) return;
    setError(null);
    try {
      await deleteMutation.mutateAsync(event.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!dateStr.trim()) {
      setError("Event date is required.");
      return;
    }

    const primary = posters[0] ?? null;
    const formattedDate = formatEventDateTime(dateStr, hour, minute, period);
    const cleanedCoordinators = coordinators.map(serializeCoordinator).filter(Boolean);
    const normalizedFee = formatRegFee(regFee);
    if (normalizedFee !== regFee) setRegFee(normalizedFee);

    const parsedOrder = Number.parseInt(displayOrder, 10);
    const candidate = {
      id: event?.id,
      site,
      status,
      title,
      description,
      slug,
      event_date: formattedDate,
      venue,
      reg_fee: normalizedFee,
      reg_deadline: regDeadline,
      registration_open: registrationOpen,
      registration_link: registrationLink,
      is_published: isPublished,
      show_on_iste: site === "athena" ? showOnIste : false,
      display_order: Number.isFinite(parsedOrder) && parsedOrder >= 0 ? parsedOrder : 0,
      program_coordinators: cleanedCoordinators,
      poster_url: primary?.url ?? null,
      poster_path: primary?.path || null,
      posters,
    };

    const parsed = eventFormSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the required fields.");
      return;
    }

    try {
      await saveMutation.mutateAsync({
        values: parsed.data,
        removedPosterPaths: removedOriginalPaths,
      });
      sessionUploadedPathsRef.current = [];
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex items-end md:items-center justify-center md:p-6"
    >
      <div className="w-full h-[94dvh] md:h-auto md:max-h-[90vh] md:max-w-4xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-xl md:rounded-lg shadow-xl flex flex-col overflow-hidden">
        <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 id="event-modal-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {isEditing ? "Edit Event" : "New Event"}
            </h2>
            <span className="inline-flex items-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 px-2 py-0.5 text-xs font-medium">
              {SITE_CONFIG[site].label}
            </span>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleCancel}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </header>

        <form id="event-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-6">
          {error && (
            <div className="md:col-span-12 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Left: Posters & Guidelines Gallery */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Posters &amp; Guidelines ({posters.length})
              </span>
              <span className="text-[11px] text-zinc-400">
                First image is the cover
              </span>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesSelect(e.dataTransfer.files);
              }}
              className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 flex flex-col items-center justify-center gap-2 text-center"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => handleFilesSelect(e.target.files)}
              />
              <div className="w-8 h-8 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-500">
                <UploadIcon className="w-4 h-4" />
              </div>
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:underline disabled:opacity-50"
                >
                  {uploading ? "Compressing & uploading..." : "Upload poster or guideline images"}
                </button>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Select multiple images or drag &amp; drop. Auto-compressed to WebP.
                </p>
              </div>
            </div>

            {posters.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40 aspect-video flex flex-col items-center justify-center gap-1.5 text-zinc-400">
                <ImageIcon className="w-5 h-5" />
                <span className="text-xs">No images added yet</span>
              </div>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {posters.map((poster, index) => (
                  <li
                    key={`${poster.path || poster.url}-${index}`}
                    className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2 flex items-center gap-3"
                  >
                    <div className="relative w-20 aspect-video rounded overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0">
                      <img
                        src={poster.url}
                        alt={poster.label || `Poster ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {index === 0 && (
                        <span className="absolute top-1 left-1 rounded bg-zinc-900/85 text-white px-1.5 py-0.5 text-[10px] font-medium leading-none">
                          Cover
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <input
                        type="text"
                        value={poster.label ?? ""}
                        onChange={(e) => handleLabelChange(index, e.target.value)}
                        placeholder={index === 0 ? "Label (e.g. Main Poster)" : "Label (e.g. Guidelines)"}
                        maxLength={60}
                        className="w-full h-7 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMovePoster(index, -1)}
                            aria-label="Move earlier"
                            className="inline-flex items-center justify-center w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-30"
                          >
                            <ChevronLeftIcon className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === posters.length - 1}
                            onClick={() => handleMovePoster(index, 1)}
                            aria-label="Move later"
                            className="inline-flex items-center justify-center w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-30"
                          >
                            <ChevronRightIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemovePoster(index)}
                          aria-label="Remove image"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline px-1.5 py-0.5"
                        >
                          <TrashIcon className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Right: Event Details */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="event-title" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Event Title <span className="text-red-500">*</span>
              </label>
              <input
                id="event-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. HackSprint 24h"
                className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="event-details" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Description <span className="text-red-500">*</span>
              </label>
              <textarea
                id="event-details"
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief overview, tracks, or highlights..."
                className="w-full rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
              />
            </div>

            {/* Date Calendar Popup + Separate Hour / Minute / AM-PM boxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="event-date" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Date <span className="text-red-500">*</span>
                </label>
                <CalendarDateInput
                  id="event-date"
                  value={dateStr}
                  onChange={setDateStr}
                  placeholder="Pick a date"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Time
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={hour}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || (Number(v) >= 1 && Number(v) <= 12)) setHour(v);
                    }}
                    placeholder="HH"
                    aria-label="Hour"
                    className="w-14 h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 text-center text-sm tabular-nums text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                  <span className="text-zinc-400 font-medium">:</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={minute}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || (Number(v) >= 0 && Number(v) <= 59 && v.length <= 2)) setMinute(v);
                    }}
                    placeholder="MM"
                    aria-label="Minute"
                    className="w-14 h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 text-center text-sm tabular-nums text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                  <select
                    aria-label="AM or PM"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as "AM" | "PM")}
                    className="h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="event-venue" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Venue <span className="text-zinc-400 font-normal">(optional)</span>
                </label>
                <input
                  id="event-venue"
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Main Engineering Block"
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="event-status" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  id="event-status"
                  required
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                >
                  <option value="ongoing">Ongoing</option>
                  <option value="latest">Latest</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="past">Past</option>
                </select>
              </div>
            </div>

            {/* Program Coordinators */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Program Coordinators
                </span>
                <button
                  type="button"
                  onClick={handleAddCoordinator}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>Add coordinator</span>
                </button>
              </div>
              <div className="flex flex-col gap-2">
                {coordinators.map((coord, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_10rem_auto] items-center gap-2">
                    <input
                      type="text"
                      value={coord.name}
                      onChange={(e) => handleCoordinatorChange(idx, "name", e.target.value)}
                      placeholder={`Coordinator ${idx + 1} name`}
                      aria-label={`Coordinator ${idx + 1} name`}
                      className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={coord.phone}
                      onChange={(e) => handleCoordinatorChange(idx, "phone", e.target.value)}
                      placeholder="Phone number"
                      aria-label={`Coordinator ${idx + 1} phone number`}
                      className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                    />
                    {coordinators.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCoordinator(idx)}
                        aria-label="Remove coordinator"
                        className="w-9 h-9 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center justify-center justify-self-end"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Registration Open / Closed + Preserved Link, Fee & Deadline */}
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Registration
                </span>
                <div className="inline-flex rounded-md bg-zinc-200/70 dark:bg-zinc-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setRegistrationOpen(false)}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      !registrationOpen
                        ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    Closed
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegistrationOpen(true)}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      registrationOpen
                        ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    Open
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="event-link" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Registration Link <span className="text-zinc-400 font-normal">(preserved when closed)</span>
                </label>
                <input
                  id="event-link"
                  type="url"
                  value={registrationLink}
                  onChange={(e) => setRegistrationLink(e.target.value)}
                  placeholder="https://forms.gle/..."
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-fee" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Registration Fee <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="event-fee"
                    type="text"
                    value={regFee}
                    onChange={(e) => setRegFee(e.target.value)}
                    onBlur={(e) => setRegFee(formatRegFee(e.target.value))}
                    placeholder="e.g. Free / ₹50"
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-deadline" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Registration Deadline <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <CalendarDateInput
                    id="event-deadline"
                    value={regDeadline}
                    onChange={setRegDeadline}
                    placeholder="Pick deadline date"
                  />
                </div>
              </div>
            </div>

            {/* Website Publishing Controls (Phase 3B schema) */}
            <div className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 p-3 flex flex-col gap-3">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Website Publishing
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="event-slug" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      URL Slug <span className="text-zinc-400 font-normal">(optional)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSlug(
                          title
                            .normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")
                            .replace(/^-+|-+$/g, ""),
                        )
                      }
                      className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 underline"
                    >
                      Auto-fill
                    </button>
                  </div>
                  <input
                    id="event-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="e.g. blender-26"
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="event-order" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Display Order
                  </label>
                  <input
                    id="event-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-8">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="w-4 h-4 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                  />
                  <span>Published on public website</span>
                </label>

                {site === "athena" && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer min-h-8">
                    <input
                      type="checkbox"
                      checked={showOnIste}
                      onChange={(e) => setShowOnIste(e.target.checked)}
                      className="w-4 h-4 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span>Show on ISTE website</span>
                  </label>
                )}
              </div>
            </div>
          </div>
        </form>

        <footer className="px-5 py-3.5 bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2.5 shrink-0">
          <div>
            {isEditing && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                className="h-9 inline-flex items-center gap-1.5 rounded-md border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 px-3 text-sm font-medium hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>{deleteMutation.isPending ? "Deleting..." : "Delete"}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleCancel}
              className="h-9 inline-flex items-center justify-center rounded-md bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 px-4 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              type="submit"
              form="event-form"
              disabled={saveMutation.isPending || uploading}
              className="h-9 inline-flex items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-4 text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {saveMutation.isPending ? "Saving..." : isEditing ? "Save changes" : "Create event"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
