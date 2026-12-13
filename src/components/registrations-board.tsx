"use client";

import { useState } from "react";
import {
  addAthenaRegEvent,
  deleteAthenaRegEvent,
  saveRegistrationsSheet,
  syncIsteRegistrationsFromMembership,
  updateAthenaRegCount,
  type AthenaEventRegRow,
  type RegistrationDeptRow,
  type RegistrationsSheet,
} from "@/app/actions/registrations";
import { PlusIcon, SwapIcon, TrashIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import type { ProfileRow } from "@/lib/schemas";

export function RegistrationsBoard({
  profile,
  initialSheet,
  initialAthenaEvents,
}: {
  profile: ProfileRow;
  initialSheet: RegistrationsSheet;
  initialAthenaEvents: AthenaEventRegRow[];
}) {
  const canEdit = profile.role === "admin" || profile.role === "reg" || profile.role === "reg-head";
  const canIssueAthenaEvents = profile.role === "admin" || profile.role === "reg-head";

  const [activeTab, setActiveTab] = useState<"iste" | "athena">("iste");

  // ISTE department table state
  const [savedSheet, setSavedSheet] = useState<RegistrationsSheet>(initialSheet);
  const [sheet, setSheet] = useState<RegistrationsSheet>(initialSheet);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Athena event counts state
  const [athenaEvents, setAthenaEvents] = useState<AthenaEventRegRow[]>(initialAthenaEvents);
  const [newEventName, setNewEventName] = useState("");
  const [addingEvent, setAddingEvent] = useState(false);
  const [countDrafts, setCountDrafts] = useState<Record<string, string>>({});
  const [savingEventId, setSavingEventId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const [dateDay = "12", dateMonth = "12", dateYear = "2026"] = sheet.reportDate.split("/");

  function updateReportDate(part: "day" | "month" | "year", val: string) {
    const clean = val.replace(/\D/g, "");
    const nextDay = part === "day" ? clean.slice(0, 2) : dateDay;
    const nextMonth = part === "month" ? clean.slice(0, 2) : dateMonth;
    const nextYear = part === "year" ? clean.slice(0, 4) : dateYear;
    setSheet((prev) => ({
      ...prev,
      reportDate: `${nextDay}/${nextMonth}/${nextYear}`,
    }));
  }

  const totals = sheet.rows.reduce(
    (acc, r) => ({
      year1: acc.year1 + r.year1,
      year2: acc.year2 + r.year2,
      year3: acc.year3 + r.year3,
      year4: acc.year4 + (r.year4 ?? 0),
      count: acc.count + r.year1 + r.year2 + r.year3 + (r.year4 ?? 0),
    }),
    { year1: 0, year2: 0, year3: 0, year4: 0, count: 0 },
  );

  const athenaTotal = athenaEvents.reduce((sum, ev) => sum + ev.count, 0);

  function updateCell(index: number, field: keyof Omit<RegistrationDeptRow, "department">, val: string) {
    const num = Math.max(0, parseInt(val || "0", 10) || 0);
    setSheet((prev) => ({
      ...prev,
      rows: prev.rows.map((r, i) => (i === index ? { ...r, [field]: num } : r)),
    }));
  }

  async function handleSaveIste() {
    setError(null);
    setSyncMessage(null);
    setSaving(true);
    try {
      const saved = await saveRegistrationsSheet(sheet);
      setSavedSheet(saved);
      setSheet(saved);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save registrations.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncFromMembership() {
    setError(null);
    setSyncMessage(null);
    setSyncing(true);
    try {
      const { sheet: syncedSheet, syncedCount } = await syncIsteRegistrationsFromMembership();
      setSavedSheet(syncedSheet);
      setSheet(syncedSheet);
      setEditing(false);
      setSyncMessage(`Synced ${syncedCount} member records from membership backend.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync from membership backend.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddAthenaEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newEventName.trim()) return;
    setError(null);
    setAddingEvent(true);
    try {
      const created = await addAthenaRegEvent(newEventName);
      setAthenaEvents((prev) => [...prev, created]);
      setNewEventName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue event.");
    } finally {
      setAddingEvent(false);
    }
  }

  async function handleSaveAthenaCount(ev: AthenaEventRegRow) {
    setError(null);
    setSavingEventId(ev.id);
    const nextCount = parseInt(countDrafts[ev.id] ?? String(ev.count), 10) || 0;
    try {
      const updated = await updateAthenaRegCount(ev.id, nextCount);
      setAthenaEvents((prev) => prev.map((r) => (r.id === ev.id ? updated : r)));
      setCountDrafts((prev) => {
        const copy = { ...prev };
        delete copy[ev.id];
        return copy;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update count.");
    } finally {
      setSavingEventId(null);
    }
  }

  async function handleDeleteAthenaEvent(id: string) {
    if (!window.confirm("Remove this event from Athena registrations?")) return;
    setError(null);
    try {
      await deleteAthenaRegEvent(id);
      setAthenaEvents((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove event.");
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Registrations
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {activeTab === "iste"
                ? "Department-wise and year-wise registration counts for ISTE."
                : "Event-wise registration counts for Athena."}
            </p>
          </div>

          <div className="inline-flex rounded-md bg-zinc-200/70 dark:bg-zinc-800 p-0.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab("iste")}
              className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === "iste"
                  ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              ISTE
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("athena")}
              className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors ${
                activeTab === "athena"
                  ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Athena
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
            {error}
          </div>
        )}

        {syncMessage && (
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-medium">
            {syncMessage}
          </div>
        )}

        {activeTab === "iste" ? (
          <section className="flex flex-col gap-3">
            {canEdit && (
              <div className="flex flex-wrap justify-end gap-2">
                {editing ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet(savedSheet);
                        setEditing(false);
                      }}
                      className="h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveIste}
                      className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save counts"}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={handleSyncFromMembership}
                      className="h-9 px-3.5 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      <SwapIcon className="w-3.5 h-3.5" />
                      <span>{syncing ? "Syncing..." : "Sync Live Counts"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="h-9 px-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      Edit counts
                    </button>
                  </>
                )}
              </div>
            )}

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
              <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-center">
                {editing ? (
                  <div className="flex items-end gap-1.5" aria-label="Report date">
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-[10px] font-medium text-zinc-400">DD</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        aria-label="Day"
                        placeholder="DD"
                        value={dateDay}
                        onChange={(e) => updateReportDate("day", e.target.value)}
                        className="h-7 w-10 text-center rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                      />
                    </div>
                    <span className="text-zinc-400 text-xs font-semibold pb-1">/</span>
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-[10px] font-medium text-zinc-400">MM</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        aria-label="Month"
                        placeholder="MM"
                        value={dateMonth}
                        onChange={(e) => updateReportDate("month", e.target.value)}
                        className="h-7 w-10 text-center rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                      />
                    </div>
                    <span className="text-zinc-400 text-xs font-semibold pb-1">/</span>
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-[10px] font-medium text-zinc-400">YYYY</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        aria-label="Year"
                        placeholder="YYYY"
                        value={dateYear}
                        onChange={(e) => updateReportDate("year", e.target.value)}
                        className="h-7 w-14 text-center rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-semibold tracking-wide tabular-nums text-zinc-900 dark:text-zinc-100">
                    {sheet.reportDate}
                  </span>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-800/60">
                      <th scope="col" className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                        Department
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        1st year
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        2nd year
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        3rd year
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                        4th year
                      </th>
                      <th scope="col" className="px-5 py-2.5 text-right text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        count
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {sheet.rows.map((row, idx) => {
                      const rowTotal = row.year1 + row.year2 + row.year3 + (row.year4 ?? 0);
                      return (
                        <tr
                          key={row.department}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="px-5 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {row.department}
                          </td>
                          {(["year1", "year2", "year3", "year4"] as const).map((field) => {
                            const val = row[field] ?? 0;
                            return (
                              <td key={field} className="px-4 py-2.5 text-right text-sm tabular-nums text-zinc-600 dark:text-zinc-300">
                                {editing ? (
                                  <input
                                    type="number"
                                    min={0}
                                    value={val}
                                    onChange={(e) => updateCell(idx, field, e.target.value)}
                                    className="w-16 h-7 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 text-right text-xs tabular-nums"
                                  />
                                ) : val > 0 ? (
                                  val
                                ) : (
                                  <span className="text-zinc-300 dark:text-zinc-700">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-5 py-2.5 text-right text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {rowTotal > 0 ? rowTotal : <span className="text-zinc-300 dark:text-zinc-700">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950/60 font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
                      <td className="px-5 py-3">Total count</td>
                      <td className="px-4 py-3 text-right">{totals.year1}</td>
                      <td className="px-4 py-3 text-right">{totals.year2}</td>
                      <td className="px-4 py-3 text-right">{totals.year3}</td>
                      <td className="px-4 py-3 text-right">{totals.year4}</td>
                      <td className="px-5 py-3 text-right">{totals.count}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </section>
        ) : (
          <section className="flex flex-col gap-4">
            {canIssueAthenaEvents && (
              <form
                onSubmit={handleAddAthenaEvent}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
              >
                <input
                  type="text"
                  required
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  placeholder="Issue new Athena event name (e.g. RoboWars, CodeSprint)..."
                  className="flex-1 h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={addingEvent}
                  className="h-9 px-4 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 shrink-0"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  <span>{addingEvent ? "Adding..." : "Issue Event"}</span>
                </button>
              </form>
            )}

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
              {athenaEvents.length === 0 ? (
                <div className="py-12 px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {canIssueAthenaEvents
                    ? "No Athena events issued yet. Add one above."
                    : "No Athena events issued yet by Reg Head."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-800/60">
                        <th scope="col" className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                          Event
                        </th>
                        <th scope="col" className="px-5 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                          Registrations
                        </th>
                        <th scope="col" className="px-5 py-2.5 text-right text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {athenaEvents.map((ev) => {
                        const draftVal = countDrafts[ev.id] ?? String(ev.count);
                        const isDirty = Number(draftVal) !== ev.count;
                        return (
                          <tr key={ev.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                            <td className="px-5 py-3">
                              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                {ev.eventName}
                              </p>
                              {ev.updatedBy && (
                                <p className="text-[11px] text-zinc-400">
                                  Updated by {ev.updatedBy}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Registration count for ${ev.eventName}`}
                                value={draftVal}
                                onChange={(e) =>
                                  setCountDrafts((prev) => ({ ...prev, [ev.id]: e.target.value }))
                                }
                                className="w-24 h-8 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-right text-sm font-medium tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                              />
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={savingEventId === ev.id || !isDirty}
                                  onClick={() => handleSaveAthenaCount(ev)}
                                  className="h-8 px-3 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 disabled:opacity-40"
                                >
                                  {savingEventId === ev.id ? "Saving..." : "Update"}
                                </button>
                                {canIssueAthenaEvents && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAthenaEvent(ev.id)}
                                    aria-label={`Delete ${ev.eventName}`}
                                    className="w-8 h-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                                  >
                                    <TrashIcon className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950/60 font-semibold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
                        <td className="px-5 py-3">Total Athena Registrations</td>
                        <td className="px-5 py-3 text-right">{athenaTotal}</td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
