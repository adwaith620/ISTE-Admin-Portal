"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EditIcon,
  ImageIcon,
  MapPinIcon,
  MoreVerticalIcon,
  PlusIcon,
  SearchIcon,
  SwapIcon,
  TrashIcon,
  UsersIcon,
} from "@/components/icons";
import { NavDrawer } from "@/components/nav-drawer";
import { ThemeToggle } from "@/components/theme-toggle";
import { useDeleteEvent, useEvents, useUpdateEventStatus } from "@/hooks/use-events";
import { EVENT_STATUS_DOTS, EVENT_STATUS_TABS, ROLE_GROUPS } from "@/lib/constants";
import { hasRole, ROLE_LABELS } from "@/lib/roles";
import type { EventRow, EventStatus, ProfileRow } from "@/lib/schemas";
import { SITE_CONFIG, type SiteKey } from "@/lib/site-config";

const EventFormModal = dynamic(
  () => import("@/components/event-form-modal").then((m) => m.EventFormModal),
  { ssr: false },
);

function EventCardMedia({ event }: { event: EventRow }) {
  const posters =
    event.posters && event.posters.length > 0
      ? event.posters
      : event.poster_url
        ? [{ url: event.poster_url, path: event.poster_path ?? "", label: "" }]
        : [];

  const [index, setIndex] = useState(0);
  const safeIndex = index < posters.length ? index : 0;
  const current = posters[safeIndex];

  if (posters.length === 0) {
    return (
      <div className="aspect-video w-full rounded-t-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-400">
        <ImageIcon className="w-6 h-6" />
      </div>
    );
  }

  return (
    <div className="group/media relative aspect-video w-full rounded-t-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-800">
      <img
        src={current.url}
        alt={current.label || `${event.title} poster`}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />

      {current.label && (
        <span className="absolute top-2 left-2 rounded bg-zinc-950/75 backdrop-blur-sm text-white px-2 py-0.5 text-[11px] font-medium">
          {current.label}
        </span>
      )}

      {posters.length > 1 && (
        <>
          <span className="absolute top-2 right-2 rounded bg-zinc-950/75 backdrop-blur-sm text-white px-2 py-0.5 text-[11px] font-medium tabular-nums">
            {safeIndex + 1} / {posters.length}
          </span>

          <button
            type="button"
            aria-label="Previous image"
            onClick={() => setIndex((prev) => (prev - 1 + posters.length) % posters.length)}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-zinc-950/70 text-white flex items-center justify-center opacity-0 group-hover/media:opacity-100 transition-opacity hover:bg-zinc-950"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Next image"
            onClick={() => setIndex((prev) => (prev + 1) % posters.length)}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-zinc-950/70 text-white flex items-center justify-center opacity-0 group-hover/media:opacity-100 transition-opacity hover:bg-zinc-950"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}

export function EventsBoard({
  site,
  profile,
  initialEvents,
}: {
  site: SiteKey;
  profile: ProfileRow;
  initialEvents: EventRow[];
}) {
  const router = useRouter();
  const { data: events = [] } = useEvents(site, initialEvents);
  const statusMutation = useUpdateEventStatus(site);
  const deleteMutation = useDeleteEvent(site);

  const canManage = hasRole(profile.role, ROLE_GROUPS.EVENTS);

  const [activeTab, setActiveTab] = useState<EventStatus>("ongoing");
  const [search, setSearch] = useState("");
  const [modalEvent, setModalEvent] = useState<EventRow | null | undefined>(undefined);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [mobileSheetEvent, setMobileSheetEvent] = useState<EventRow | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    function onDocClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-event-menu]")) return;
      setOpenMenuId(null);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenMenuId(null);
    }
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId]);

  const counts = useMemo(
    () => ({
      ongoing: events.filter((e) => e.status === "ongoing").length,
      latest: events.filter((e) => e.status === "latest").length,
      upcoming: events.filter((e) => e.status === "upcoming").length,
      past: events.filter((e) => e.status === "past").length,
    }),
    [events],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter(
      (e) =>
        e.status === activeTab &&
        (!q ||
          e.title.toLowerCase().includes(q) ||
          (e.description ?? "").toLowerCase().includes(q) ||
          (e.venue ?? "").toLowerCase().includes(q)),
    );
  }, [events, activeTab, search]);

  async function handleQuickStatus(event: EventRow, nextStatus: EventStatus) {
    setOpenMenuId(null);
    setMobileSheetEvent(null);
    setActionError(null);
    try {
      await statusMutation.mutateAsync({ id: event.id, status: nextStatus });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to move event.");
    }
  }

  async function handleDelete(event: EventRow) {
    setOpenMenuId(null);
    setMobileSheetEvent(null);
    setActionError(null);
    if (!window.confirm(`Delete "${event.title}"? This also removes all uploaded images.`)) return;
    try {
      await deleteMutation.mutateAsync(event.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete event.");
    }
  }

  const siteInfo = SITE_CONFIG[site];
  const roleLabel = ROLE_LABELS[profile.role];

  return (
    <div className="relative min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <header className="sticky top-0 z-20 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <NavDrawer profile={profile} />

            <Link
              href="/"
              aria-label="Back to workspaces"
              className="w-7 h-7 rounded-md bg-zinc-900 dark:bg-zinc-800 p-1 flex items-center justify-center shrink-0"
            >
              <img
                src={siteInfo.logo}
                alt={`${siteInfo.label} logo`}
                className={`w-full h-full object-contain ${siteInfo.invertLogo ? "brightness-0 invert" : ""}`}
              />
            </Link>

            <div
              role="group"
              aria-label="Workspace switcher"
              className="hidden sm:inline-flex items-center rounded-md bg-zinc-100 dark:bg-zinc-900 p-0.5 border border-zinc-200 dark:border-zinc-800"
            >
              {(["iste", "athena"] as const).map((key) => (
                <Link
                  key={key}
                  href={`/${key}/events`}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                    site === key
                      ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {SITE_CONFIG[key].label}
                </Link>
              ))}
            </div>

            <select
              aria-label="Switch workspace"
              value={site}
              onChange={(e) => router.push(`/${e.target.value}/events`)}
              className="sm:hidden h-8 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-2 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="iste">ISTE</option>
              <option value="athena">Athena</option>
            </select>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />

            <span
              role="status"
              className="inline-flex items-center rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 px-2 py-0.5 text-xs font-medium"
            >
              {roleLabel}
            </span>

            {canManage && (
              <button
                type="button"
                onClick={() => setModalEvent(null)}
                className="hidden md:inline-flex items-center gap-1.5 h-9 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3.5 text-sm font-medium transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Add Event</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {siteInfo.label} Events
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {siteInfo.pageSubtitle}
          </p>
        </div>

        {actionError && (
          <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium flex items-center justify-between gap-2">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800">
          <nav aria-label="Event status tabs" className="flex items-center gap-5 overflow-x-auto">
            {EVENT_STATUS_TABS.map((tab) => {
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
              placeholder="Search events..."
              aria-label="Search events"
              className="w-full h-9 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-8 pr-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-14 px-6 text-center flex flex-col items-center gap-2">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No {activeTab} events found
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {search ? "Try clearing your search filter." : `Create a new event for ${siteInfo.label} to get started.`}
            </p>
          </div>
        ) : (
          <section
            aria-label={`${activeTab} events`}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch"
          >
            {filtered.map((event) => {
              const otherStatuses = EVENT_STATUS_TABS.filter((t) => t.key !== event.status);
              const menuOpen = openMenuId === event.id;

              return (
                <article
                  key={event.id}
                  className="h-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg flex flex-col transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
                >
                  <EventCardMedia event={event} />

                  <div className="p-4 flex-1 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 capitalize">
                          <span className={`w-1.5 h-1.5 rounded-full ${EVENT_STATUS_DOTS[event.status]}`} />
                          {event.status}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            event.registration_open
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                          }`}
                        >
                          {event.registration_open ? "Reg Open" : "Reg Closed"}
                        </span>
                        {event.is_published === false && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                            Draft
                          </span>
                        )}
                        {site === "athena" && event.show_on_iste && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                            On ISTE
                          </span>
                        )}
                        {(event.display_order ?? 0) > 0 && (
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                            #{event.display_order}
                          </span>
                        )}
                      </div>

                      {canManage && (
                        <div data-event-menu className="relative inline-block text-left">
                          <button
                            type="button"
                            aria-label={`Event actions for ${event.title}`}
                            aria-expanded={menuOpen}
                            onClick={() => {
                              if (window.innerWidth < 768) {
                                setMobileSheetEvent(event);
                              } else {
                                setOpenMenuId(menuOpen ? null : event.id);
                              }
                            }}
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                          >
                            <MoreVerticalIcon className="w-4 h-4" />
                          </button>

                          {menuOpen && (
                            <ul
                              role="menu"
                              className="absolute right-0 top-full mt-1.5 w-48 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl py-1 z-40"
                            >
                              <li role="menuitem">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setModalEvent(event);
                                  }}
                                  className="w-full px-3 py-1.5 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-left"
                                >
                                  <EditIcon className="w-3.5 h-3.5 text-zinc-400" />
                                  <span>Edit event</span>
                                </button>
                              </li>
                              {otherStatuses.map((target) => (
                                <li key={target.key} role="menuitem">
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStatus(event, target.key)}
                                    className="w-full px-3 py-1.5 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 text-left"
                                  >
                                    <SwapIcon className="w-3.5 h-3.5 text-zinc-400" />
                                    <span>Move to {target.shortLabel}</span>
                                  </button>
                                </li>
                              ))}
                              <li role="separator" className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                              <li role="menuitem">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(event)}
                                  className="w-full px-3 py-1.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 text-left"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </li>
                            </ul>
                          )}
                        </div>
                      )}
                    </div>

                    <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                      {event.title}
                    </h2>

                    {(event.event_date || event.venue) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {event.event_date && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarIcon className="w-3.5 h-3.5" />
                            <span>{event.event_date}</span>
                          </span>
                        )}
                        {event.venue && (
                          <span className="inline-flex items-center gap-1">
                            <MapPinIcon className="w-3.5 h-3.5" />
                            <span>{event.venue}</span>
                          </span>
                        )}
                      </div>
                    )}

                    {event.description && (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {event.description}
                      </p>
                    )}

                    {event.program_coordinators && event.program_coordinators.length > 0 && (
                      <div className="pt-1 mt-auto flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        <UsersIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{event.program_coordinators.join(", ")}</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {canManage && (
        <button
          type="button"
          onClick={() => setModalEvent(null)}
          className="md:hidden fixed bottom-5 right-4 z-20 h-11 inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-4 shadow-lg text-sm font-medium"
        >
          <PlusIcon className="w-4 h-4" />
          <span>Add Event</span>
        </button>
      )}

      {mobileSheetEvent && canManage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Event actions"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileSheetEvent(null);
          }}
          className="fixed inset-0 z-40 bg-black/50 flex items-end justify-center md:hidden"
        >
          <div className="w-full bg-white dark:bg-zinc-900 rounded-t-xl border-t border-zinc-200 dark:border-zinc-800 p-4 pb-6 shadow-xl flex flex-col gap-1">
            <div className="w-9 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-2 pb-1">
              {mobileSheetEvent.title}
            </p>
            <button
              type="button"
              onClick={() => {
                const target = mobileSheetEvent;
                setMobileSheetEvent(null);
                setModalEvent(target);
              }}
              className="w-full h-11 px-2 rounded-md flex items-center gap-3 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-medium"
            >
              <EditIcon className="w-4 h-4 text-zinc-500" />
              <span>Edit event</span>
            </button>
            {EVENT_STATUS_TABS.filter((t) => t.key !== mobileSheetEvent.status).map((target) => (
              <button
                key={target.key}
                type="button"
                onClick={() => handleQuickStatus(mobileSheetEvent, target.key)}
                className="w-full h-11 px-2 rounded-md flex items-center gap-3 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-sm font-medium"
              >
                <SwapIcon className="w-4 h-4 text-zinc-500" />
                <span>Move to {target.shortLabel}</span>
              </button>
            ))}
            <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
            <button
              type="button"
              onClick={() => handleDelete(mobileSheetEvent)}
              className="w-full h-11 px-2 rounded-md flex items-center gap-3 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-left text-sm font-medium"
            >
              <TrashIcon className="w-4 h-4" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {modalEvent !== undefined && (
        <EventFormModal
          site={site}
          event={modalEvent}
          defaultStatus={activeTab}
          onClose={() => setModalEvent(undefined)}
        />
      )}
    </div>
  );
}
