"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  addAthenaRegEvent,
  deleteAthenaRegEvent,
  fetchLiveMembershipData,
  updateAthenaRegCount,
  type AthenaEventRegRow,
  type LiveMembershipData,
} from "@/app/actions/registrations";
import { PlusIcon, SearchIcon, SwapIcon, TrashIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import { MEMBERSHIP_REFRESH_INTERVAL_MS, ROLE_GROUPS } from "@/lib/constants";
import { hasRole } from "@/lib/roles";
import type { ProfileRow } from "@/lib/schemas";

/** Displays live ISTE membership counts (table-wise & student-wise) and Athena event registrations. */
export function RegistrationsBoard({
  profile,
  initialMembership,
  initialAthenaEvents,
}: {
  profile: ProfileRow;
  initialMembership: LiveMembershipData;
  initialAthenaEvents: AthenaEventRegRow[];
}) {
  const canIssueAthenaEvents = hasRole(profile.role, ROLE_GROUPS.REG_ADMIN);

  const [activeTab, setActiveTab] = useState<"iste" | "athena">("iste");
  const [isteView, setIsteView] = useState<"table" | "students">("table");
  const [studentSearch, setStudentSearch] = useState("");

  // Poll membership backend frequently so counts and student list stay live
  const {
    data: membership = initialMembership,
    isFetching: refreshing,
    refetch: refetchMembership,
  } = useQuery({
    queryKey: ["live-membership"],
    queryFn: () => fetchLiveMembershipData(),
    initialData: initialMembership,
    refetchInterval: MEMBERSHIP_REFRESH_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });

  // Athena event counts state
  const [athenaEvents, setAthenaEvents] = useState<AthenaEventRegRow[]>(initialAthenaEvents);
  const [newEventName, setNewEventName] = useState("");
  const [addingEvent, setAddingEvent] = useState(false);
  const [countDrafts, setCountDrafts] = useState<Record<string, string>>({});
  const [savingEventId, setSavingEventId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totals = useMemo(
    () =>
      membership.rows.reduce(
        (acc, r) => ({
          year1: acc.year1 + r.year1,
          year2: acc.year2 + r.year2,
          year3: acc.year3 + r.year3,
          year4: acc.year4 + (r.year4 ?? 0),
          count: acc.count + r.year1 + r.year2 + r.year3 + (r.year4 ?? 0),
        }),
        { year1: 0, year2: 0, year3: 0, year4: 0, count: 0 },
      ),
    [membership.rows],
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return membership.students;
    return membership.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.branch.toLowerCase().includes(q) ||
        s.year.toLowerCase().includes(q),
    );
  }, [membership.students, studentSearch]);

  const athenaTotal = athenaEvents.reduce((sum, ev) => sum + ev.count, 0);
  const displayError = error ?? membership.error ?? null;
  const lastUpdatedTime = useMemo(() => {
    const d = new Date(membership.updatedAtIso);
    if (Number.isNaN(d.getTime())) return membership.reportDate;
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }, [membership.updatedAtIso, membership.reportDate]);

  /** Creates a new Athena event entry for registration tracking. */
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

  /** Saves an updated registration count for an Athena event. */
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

  /** Removes an Athena event entry from registration tracking. */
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
                ? "Live membership counts and student registrations from the ISTE membership backend."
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

        {displayError && (
          <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
            {displayError}
          </div>
        )}

        {activeTab === "iste" ? (
          <section className="flex flex-col gap-4">
            {/* Big Total Membership Count Banner */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Total ISTE Memberships
                </span>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl sm:text-5xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
                    {membership.totalCount}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Updated {membership.reportDate} · {lastUpdatedTime}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="ISTE membership view mode"
                  className="inline-flex rounded-md bg-zinc-100 dark:bg-zinc-800 p-0.5 border border-zinc-200 dark:border-zinc-700"
                >
                  <button
                    type="button"
                    onClick={() => setIsteView("table")}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      isteView === "table"
                        ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    Table Wise
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsteView("students")}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      isteView === "students"
                        ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    Student Wise
                  </button>
                </div>

                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => refetchMembership()}
                  className="h-8 px-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                >
                  <SwapIcon className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                  <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
                </button>
              </div>
            </div>

            {isteView === "table" ? (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-center">
                  <span className="text-xs font-semibold tracking-wide tabular-nums text-zinc-900 dark:text-zinc-100">
                    {membership.reportDate}
                  </span>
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
                      {membership.rows.map((row) => {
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
                                  {val > 0 ? val : <span className="text-zinc-300 dark:text-zinc-700">—</span>}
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
            ) : (
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-950/60">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Showing {filteredStudents.length} of {membership.students.length} students
                  </span>

                  <div className="relative w-full sm:w-64">
                    <SearchIcon className="w-4 h-4 text-zinc-400 absolute left-2.5 top-2.5 pointer-events-none" />
                    <input
                      type="search"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search name, branch, year..."
                      aria-label="Search students"
                      className="w-full h-8 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 pl-8 pr-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                    />
                  </div>
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="py-12 px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No matching student registrations found.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-800/60">
                          <th scope="col" className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Student Name
                          </th>
                          <th scope="col" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Branch
                          </th>
                          <th scope="col" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Year
                          </th>
                          <th scope="col" className="px-5 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Date Taken
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {filteredStudents.map((student) => (
                          <tr
                            key={student.id}
                            className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="px-5 py-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {student.name}
                            </td>
                            <td className="px-4 py-2.5 text-sm text-zinc-600 dark:text-zinc-300">
                              {student.branch}
                            </td>
                            <td className="px-4 py-2.5 text-sm text-zinc-600 dark:text-zinc-300">
                              {student.year}
                            </td>
                            <td className="px-5 py-2.5 text-right text-sm tabular-nums text-zinc-600 dark:text-zinc-300">
                              {student.dateTaken}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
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
