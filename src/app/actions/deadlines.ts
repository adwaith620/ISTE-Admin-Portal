"use server";

import { requireRole } from "@/lib/auth";
import { DB_TABLES, R, ROLE_GROUPS, STORAGE_PATHS } from "@/lib/constants";
import { createRecord, deleteRecord, listRecords, updateRecord } from "@/lib/crud";
import { canAssignDeadlines, getRoleTeam, isHeadRole } from "@/lib/roles";
import {
  createDeadlineSchema,
  type CreateDeadlineValues,
  type DeadlineChecklistItem,
  type DeadlineRow,
  type ProfileRow,
} from "@/lib/schemas";

/** Ensures checklist is always an array on normalized deadline rows. */
function normalizeDeadlineRow(row: DeadlineRow): DeadlineRow {
  return {
    ...row,
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
  };
}

/** Checks if the user is allowed to view or update status for a deadline row. */
function canViewDeadline(profile: ProfileRow, row: DeadlineRow): boolean {
  if (profile.role === R.a) return true;
  if (row.team === "Common") return true;
  const userTeam = getRoleTeam(profile.role);
  return Boolean(userTeam && row.team === userTeam);
}

/** Fetches all deadlines visible to the authenticated user's team. */
export async function fetchDeadlines(): Promise<DeadlineRow[]> {
  const profile = await requireRole(ROLE_GROUPS.ALL, { redirectOnFail: false });
  const rows = await listRecords<DeadlineRow>({
    table: DB_TABLES.deadlines,
    orderBy: { column: "created_at", ascending: false },
    normalize: normalizeDeadlineRow,
    fallback: { storagePath: STORAGE_PATHS.deadlines, defaultData: [] },
  });
  return rows.filter((r) => canViewDeadline(profile, r));
}

/** Creates a new team deadline (Admins for any team, Team Heads for their own team). */
export async function createDeadline(input: CreateDeadlineValues): Promise<DeadlineRow> {
  const profile = await requireRole(ROLE_GROUPS.ALL, { redirectOnFail: false });
  if (!canAssignDeadlines(profile.role)) {
    throw new Error("Only Admins and Team Heads can assign deadlines.");
  }

  const parsed = createDeadlineSchema.parse(input);
  if (isHeadRole(profile.role)) {
    const headTeam = getRoleTeam(profile.role);
    if (!headTeam || parsed.team !== headTeam) {
      throw new Error("Team Heads can only assign deadlines for their own team.");
    }
  }

  const checklist: DeadlineChecklistItem[] = (parsed.checklist ?? []).map((text) => ({
    id: crypto.randomUUID(),
    text,
    done: false,
  }));

  const payload = {
    event_title: parsed.event_title,
    team: parsed.team,
    task_title: parsed.task_title,
    due_date: parsed.due_date,
    status_note: "",
    checklist,
    updated_by: profile.id,
    updated_by_name: profile.username,
  };

  const now = new Date().toISOString();
  return createRecord<DeadlineRow>({
    table: DB_TABLES.deadlines,
    payload,
    normalize: normalizeDeadlineRow,
    fallback: {
      storagePath: STORAGE_PATHS.deadlines,
      defaultData: [],
      prepend: true,
      buildRow: () => ({ id: crypto.randomUUID(), ...payload, created_at: now, updated_at: now }),
    },
  });
}

/** Updates the status note on a visible deadline. */
export async function updateDeadlineStatus(id: string, statusNote: string): Promise<DeadlineRow> {
  const profile = await requireRole(ROLE_GROUPS.ALL, { redirectOnFail: false });
  const trimmedNote = statusNote.trim();

  return updateRecord<DeadlineRow>({
    table: DB_TABLES.deadlines,
    match: { id },
    authorize: (row) => {
      if (!canViewDeadline(profile, row)) {
        throw new Error("Forbidden: you cannot update this team's deadline.");
      }
    },
    payload: {
      status_note: trimmedNote,
      updated_by: profile.id,
      updated_by_name: profile.username,
    },
    normalize: normalizeDeadlineRow,
    notFoundMessage: "Deadline not found.",
    fallback: {
      storagePath: STORAGE_PATHS.deadlines,
      defaultData: [],
      idKey: "id",
      idValue: id,
      apply: (row) => ({
        ...row,
        status_note: trimmedNote,
        updated_by: profile.id,
        updated_by_name: profile.username,
        updated_at: new Date().toISOString(),
      }),
    },
  });
}

/** Toggles completion state of a single checklist item inside a deadline. */
export async function toggleDeadlineChecklistItem(
  deadlineId: string,
  itemId: string,
  done: boolean,
): Promise<DeadlineRow> {
  const profile = await requireRole(ROLE_GROUPS.ALL, { redirectOnFail: false });
  const toggleList = (list: DeadlineChecklistItem[]) =>
    list.map((item) => (item.id === itemId ? { ...item, done } : item));

  return updateRecord<DeadlineRow>({
    table: DB_TABLES.deadlines,
    match: { id: deadlineId },
    authorize: (row) => {
      if (!canViewDeadline(profile, row)) {
        throw new Error("Forbidden: you cannot update this team's deadline.");
      }
    },
    payload: (row) => ({
      checklist: toggleList(row.checklist),
      updated_by: profile.id,
      updated_by_name: profile.username,
    }),
    normalize: normalizeDeadlineRow,
    notFoundMessage: "Deadline not found.",
    fallback: {
      storagePath: STORAGE_PATHS.deadlines,
      defaultData: [],
      idKey: "id",
      idValue: deadlineId,
      apply: (row) => ({
        ...row,
        checklist: toggleList(row.checklist),
        updated_by: profile.id,
        updated_by_name: profile.username,
        updated_at: new Date().toISOString(),
      }),
    },
  });
}

/** Deletes a deadline (Admins for any deadline, Team Heads for their own team). */
export async function deleteDeadline(id: string): Promise<void> {
  const profile = await requireRole(ROLE_GROUPS.ALL, { redirectOnFail: false });
  if (!canAssignDeadlines(profile.role)) {
    throw new Error("Forbidden: insufficient permissions.");
  }

  await deleteRecord<DeadlineRow>({
    table: DB_TABLES.deadlines,
    match: { id },
    authorize: (row) => {
      if (isHeadRole(profile.role) && row.team !== getRoleTeam(profile.role)) {
        throw new Error("Team Heads can only delete deadlines for their own team.");
      }
    },
    normalize: normalizeDeadlineRow,
    fallback: {
      storagePath: STORAGE_PATHS.deadlines,
      defaultData: [],
      idKey: "id",
      idValue: id,
    },
  });
}
