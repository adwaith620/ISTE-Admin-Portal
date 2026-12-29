"use client";

import { useMemo, useRef, useState } from "react";
import {
  createDeadline,
  deleteDeadline,
  toggleDeadlineChecklistItem,
  updateDeadlineStatus,
} from "@/app/actions/deadlines";
import { CalendarDateInput } from "@/components/date-time-picker";
import { PlusIcon, TrashIcon } from "@/components/icons";
import { PortalHeader } from "@/components/portal-header";
import { R } from "@/lib/constants";
import { canAssignDeadlines, getRoleTeam, isHeadRole } from "@/lib/roles";
import {
  createDeadlineSchema,
  DEADLINE_TEAMS,
  type DeadlineRow,
  type DeadlineTeam,
  type ProfileRow,
} from "@/lib/schemas";

/** Computes elapsed percentage and overdue label for a deadline card. */
function getDeadlineMeter(createdAt: string, dueDateStr: string): {
  pct: number;
  overdue: boolean;
  label: string;
} {
  const parsedDue = new Date(dueDateStr);
  if (Number.isNaN(parsedDue.getTime())) {
    return { pct: 10, overdue: false, label: dueDateStr };
  }

  const dueEnd = new Date(
    parsedDue.getFullYear(),
    parsedDue.getMonth(),
    parsedDue.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();
  const now = Date.now();

  if (now > dueEnd) {
    const overdueDays = Math.max(1, Math.ceil((now - dueEnd) / 86_400_000));
    return {
      pct: 100,
      overdue: true,
      label: `Overdue by ${overdueDays}d`,
    };
  }

  const createdMs = new Date(createdAt).getTime();
  const startMs = Number.isNaN(createdMs) ? dueEnd - 7 * 86_400_000 : createdMs;
  const total = Math.max(dueEnd - startMs, 86_400_000);
  const elapsed = Math.max(0, now - startMs);
  const pct = Math.min(100, Math.max(8, Math.round((elapsed / total) * 100)));

  const daysLeft = Math.floor((dueEnd - now) / 86_400_000);
  const label = daysLeft === 0 ? "Due today" : `${daysLeft}d left`;

  return { pct, overdue: false, label };
}

export function DeadlinesManager({
  profile,
  initialDeadlines,
}: {
  profile: ProfileRow;
  initialDeadlines: DeadlineRow[];
}) {
  const isAdmin = profile.role === R.a;
  const isHead = isHeadRole(profile.role);
  const canCreate = canAssignDeadlines(profile.role);
  const myTeam = getRoleTeam(profile.role);

  const [deadlines, setDeadlines] = useState<DeadlineRow[]>(initialDeadlines);
  const [teamFilter, setTeamFilter] = useState<string>("all");

  // Add deadline form
  const [eventTitle, setEventTitle] = useState("");
  const [team, setTeam] = useState<DeadlineTeam>(() =>
    isHead && myTeam ? myTeam : "Tech",
  );
  const [taskTitle, setTaskTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [checklistInputs, setChecklistInputs] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Member status drafts & checklist concurrency guards
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const checklistSeqRef = useRef<Record<string, number>>({});
  const checklistConfirmedRef = useRef<Record<string, boolean>>({});
  const checklistInFlightRef = useRef<Set<string>>(new Set());

  const filtered = useMemo(() => {
    if (teamFilter === "all") return deadlines;
    return deadlines.filter((d) => d.team === teamFilter);
  }, [deadlines, teamFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const targetTeam = isHead && myTeam ? myTeam : team;
    const cleanedChecklist = checklistInputs.map((s) => s.trim()).filter(Boolean);

    const parsed = createDeadlineSchema.safeParse({
      event_title: eventTitle,
      team: targetTeam,
      task_title: taskTitle,
      due_date: dueDate,
      checklist: cleanedChecklist,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please fill all deadline fields.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createDeadline(parsed.data);
      setDeadlines((prev) => [created, ...prev]);
      setEventTitle("");
      setTaskTitle("");
      setDueDate("");
      setChecklistInputs([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add deadline.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveStatus(item: DeadlineRow) {
    setError(null);
    setSavingId(item.id);
    const nextNote = drafts[item.id] ?? item.status_note;
    try {
      const updated = await updateDeadlineStatus(item.id, nextNote);
      setDeadlines((prev) => prev.map((d) => (d.id === item.id ? updated : d)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleToggleCheck(deadlineId: string, itemId: string, done: boolean) {
    setError(null);
    const key = `${deadlineId}:${itemId}`;
    const seq = (checklistSeqRef.current[key] ?? 0) + 1;
    checklistSeqRef.current[key] = seq;
    checklistInFlightRef.current.add(key);

    const currentDeadline = deadlines.find((d) => d.id === deadlineId);
    const currentItem = currentDeadline?.checklist.find((c) => c.id === itemId);
    const confirmedFallback = currentItem?.done ?? !done;
    if (!(key in checklistConfirmedRef.current)) {
      checklistConfirmedRef.current[key] = confirmedFallback;
    }
    const prevConfirmed = checklistConfirmedRef.current[key];

    // Optimistic update for this item only
    setDeadlines((prev) =>
      prev.map((d) =>
        d.id === deadlineId
          ? {
              ...d,
              checklist: d.checklist.map((c) => (c.id === itemId ? { ...c, done } : c)),
            }
          : d,
      ),
    );
    try {
      const updated = await toggleDeadlineChecklistItem(deadlineId, itemId, done);
      if (checklistSeqRef.current[key] !== seq) return;
      checklistConfirmedRef.current[key] = done;
      checklistInFlightRef.current.delete(key);
      setDeadlines((prev) =>
        prev.map((d) => {
          if (d.id !== deadlineId) return d;
          const serverMap = new Map(updated.checklist.map((c) => [c.id, c]));
          return {
            ...updated,
            checklist: d.checklist.map((localItem) => {
              const itemKey = `${deadlineId}:${localItem.id}`;
              if (localItem.id === itemId) {
                return serverMap.get(localItem.id) ?? { ...localItem, done };
              }
              // Keep optimistic state for sibling items with an in-flight request
              if (checklistInFlightRef.current.has(itemKey)) {
                return localItem;
              }
              return serverMap.get(localItem.id) ?? localItem;
            }),
          };
        }),
      );
    } catch (err) {
      if (checklistSeqRef.current[key] !== seq) return;
      checklistInFlightRef.current.delete(key);
      setDeadlines((prev) =>
        prev.map((d) =>
          d.id === deadlineId
            ? {
                ...d,
                checklist: d.checklist.map((c) =>
                  c.id === itemId ? { ...c, done: prevConfirmed } : c,
                ),
              }
            : d,
        ),
      );
      setError(
        err instanceof Error
          ? `${err.message} Checkbox reverted.`
          : "Failed to update checkbox. Reverted.",
      );
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this deadline?")) return;
    setError(null);
    try {
      await deleteDeadline(id);
      setDeadlines((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete deadline.");
    }
  }

  const filterOptions = isAdmin
    ? DEADLINE_TEAMS
    : (["Common", ...(myTeam ? [myTeam] : [])] as DeadlineTeam[]);

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950">
      <PortalHeader profile={profile} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className={`${canCreate ? "lg:col-span-8" : "lg:col-span-12"} flex flex-col gap-4`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Team Deadlines
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {isAdmin
                  ? "Assign event deadlines to any team or Common, and track progress."
                  : isHead && myTeam
                    ? `Assign deadlines for ${myTeam} and update status on ${myTeam} & Common tasks.`
                    : `View ${myTeam ?? "Common"} & Common deadlines and update your progress.`}
              </p>
            </div>

            <select
              aria-label="Filter by team"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="h-9 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 text-xs font-medium text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">All Visible</option>
              {filterOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3 py-2 text-xs font-medium">
              {error}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 py-12 px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No deadlines found.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filtered.map((item) => {
                const currentValue = drafts[item.id] ?? item.status_note;
                const isDirty = currentValue !== item.status_note;
                const meter = getDeadlineMeter(item.created_at, item.due_date);
                const canDeleteItem =
                  isAdmin || (isHead && myTeam !== null && item.team === myTeam);

                return (
                  <article
                    key={item.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                              item.team === "Common"
                                ? "bg-indigo-600 text-white"
                                : "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                            }`}
                          >
                            {item.team}
                          </span>
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            {item.event_title}
                          </span>
                        </div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.task_title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                          Due {item.due_date}
                        </span>
                        {canDeleteItem && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            aria-label="Delete deadline"
                            className="w-7 h-7 rounded flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Deadline Meter */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] font-medium">
                        <span className={meter.overdue ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}>
                          {meter.label}
                        </span>
                        <span className="text-zinc-400 tabular-nums">{meter.pct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          style={{ width: `${meter.pct}%` }}
                          className={`h-full rounded-full transition-all ${
                            meter.overdue ? "bg-red-500" : "bg-emerald-500"
                          }`}
                        />
                      </div>
                    </div>

                    {/* Optional Checklist */}
                    {item.checklist && item.checklist.length > 0 && (
                      <ul className="flex flex-col gap-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                        {item.checklist.map((chk) => (
                          <li key={chk.id} className="flex items-center gap-2">
                            <input
                              id={`chk-${chk.id}`}
                              type="checkbox"
                              checked={chk.done}
                              onChange={(e) =>
                                handleToggleCheck(item.id, chk.id, e.target.checked)
                              }
                              className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                            />
                            <label
                              htmlFor={`chk-${chk.id}`}
                              className={`text-xs cursor-pointer select-none ${
                                chk.done
                                  ? "line-through text-zinc-400 dark:text-zinc-500"
                                  : "text-zinc-700 dark:text-zinc-200"
                              }`}
                            >
                              {chk.text}
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={currentValue}
                        onChange={(e) =>
                          setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Update status (e.g. In progress, Completed, Blocked...)"
                        className="flex-1 h-9 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingId === item.id || (!isDirty && item.status_note === currentValue)}
                        onClick={() => handleSaveStatus(item)}
                        className="h-9 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-3 text-xs font-medium hover:opacity-90 disabled:opacity-40"
                      >
                        {savingId === item.id ? "Saving..." : "Save"}
                      </button>
                    </div>

                    {item.updated_by_name && item.status_note && (
                      <p className="text-[11px] text-zinc-400">
                        Last updated by {item.updated_by_name}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {canCreate && (
          <aside className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
            <header className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Add Deadline
              </h2>
            </header>

            <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="dl-event" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Event Name
                </label>
                <input
                  id="dl-event"
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g. HackSprint 24h"
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="dl-team" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Team
                </label>
                {isHead && myTeam ? (
                  <input
                    id="dl-team"
                    type="text"
                    readOnly
                    value={myTeam}
                    className="w-full h-9 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-3 text-sm font-medium text-zinc-700 dark:text-zinc-200"
                  />
                ) : (
                  <select
                    id="dl-team"
                    value={team}
                    onChange={(e) => setTeam(e.target.value as DeadlineTeam)}
                    className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                  >
                    {DEADLINE_TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="dl-task" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Deadline Task
                </label>
                <input
                  id="dl-task"
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Finalize poster & guidelines"
                  className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="dl-due" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Due Date
                </label>
                <CalendarDateInput
                  id="dl-due"
                  value={dueDate}
                  onChange={setDueDate}
                  placeholder="Pick due date"
                />
              </div>

              {/* Optional Checkboxes */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Checkboxes <span className="text-zinc-400 font-normal">(optional)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setChecklistInputs((prev) => [...prev, ""])}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Add item</span>
                  </button>
                </div>

                {checklistInputs.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {checklistInputs.map((val, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) =>
                            setChecklistInputs((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item)),
                            )
                          }
                          placeholder={`Checklist item ${idx + 1}`}
                          className="flex-1 h-8 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setChecklistInputs((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove checklist item"
                          className="w-8 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-red-600 inline-flex items-center justify-center"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 w-full h-9 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? "Adding..." : "Add deadline"}
              </button>
            </form>
          </aside>
        )}
      </main>
    </div>
  );
}
