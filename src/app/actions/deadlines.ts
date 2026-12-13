"use server";

import { requireRole } from "@/lib/auth";
import { readPrivateJson, writePrivateJson } from "@/lib/portal-storage";
import { canAssignDeadlines, getRoleTeam, isHeadRole } from "@/lib/roles";
import {
  createDeadlineSchema,
  USER_ROLES,
  type CreateDeadlineValues,
  type DeadlineChecklistItem,
  type DeadlineRow,
  type ProfileRow,
} from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

const STORAGE_FALLBACK_PATH = "deadlines.json";
const ALL_ROLES = [...USER_ROLES];

function isMissingTableError(message: string): boolean {
  return /Could not find the table|relation .* does not exist/i.test(message);
}

function normalizeDeadlineRow(row: DeadlineRow): DeadlineRow {
  return {
    ...row,
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
  };
}

function canViewDeadline(profile: ProfileRow, row: DeadlineRow): boolean {
  if (profile.role === "admin") return true;
  if (row.team === "Common") return true;
  const userTeam = getRoleTeam(profile.role);
  return Boolean(userTeam && row.team === userTeam);
}

async function readFallbackDeadlines(): Promise<DeadlineRow[]> {
  const parsed = await readPrivateJson<DeadlineRow[]>(STORAGE_FALLBACK_PATH, []);
  return Array.isArray(parsed) ? parsed.map(normalizeDeadlineRow) : [];
}

async function writeFallbackDeadlines(rows: DeadlineRow[]): Promise<void> {
  await writePrivateJson(STORAGE_FALLBACK_PATH, rows);
}

export async function fetchDeadlines(): Promise<DeadlineRow[]> {
  const profile = await requireRole(ALL_ROLES, { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("event_deadlines")
    .select("*")
    .order("created_at", { ascending: false });

  let rows: DeadlineRow[];
  if (error) {
    rows = isMissingTableError(error.message) ? await readFallbackDeadlines() : [];
  } else {
    rows = ((data ?? []) as DeadlineRow[]).map(normalizeDeadlineRow);
  }

  return rows.filter((r) => canViewDeadline(profile, r));
}

export async function createDeadline(input: CreateDeadlineValues): Promise<DeadlineRow> {
  const profile = await requireRole(ALL_ROLES, { redirectOnFail: false });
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

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_deadlines")
    .insert({
      event_title: parsed.event_title,
      team: parsed.team,
      task_title: parsed.task_title,
      due_date: parsed.due_date,
      status_note: "",
      checklist,
      updated_by: profile.id,
      updated_by_name: profile.username,
    })
    .select("*")
    .single();

  if (error) {
    if (isMissingTableError(error.message)) {
      const now = new Date().toISOString();
      const row: DeadlineRow = {
        id: crypto.randomUUID(),
        event_title: parsed.event_title,
        team: parsed.team,
        task_title: parsed.task_title,
        due_date: parsed.due_date,
        status_note: "",
        checklist,
        updated_by: profile.id,
        updated_by_name: profile.username,
        created_at: now,
        updated_at: now,
      };
      const existing = await readFallbackDeadlines();
      await writeFallbackDeadlines([row, ...existing]);
      return row;
    }
    throw new Error(error.message);
  }
  return normalizeDeadlineRow(data as DeadlineRow);
}

export async function updateDeadlineStatus(id: string, statusNote: string): Promise<DeadlineRow> {
  const profile = await requireRole(ALL_ROLES, { redirectOnFail: false });
  const supabase = await createClient();

  const { data: existingRow, error: fetchErr } = await supabase
    .from("event_deadlines")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr && isMissingTableError(fetchErr.message)) {
    const existing = await readFallbackDeadlines();
    const idx = existing.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error("Deadline not found.");
    if (!canViewDeadline(profile, existing[idx])) {
      throw new Error("Forbidden: you cannot update this team's deadline.");
    }
    const updated: DeadlineRow = {
      ...existing[idx],
      status_note: statusNote.trim(),
      updated_by: profile.id,
      updated_by_name: profile.username,
      updated_at: new Date().toISOString(),
    };
    existing[idx] = updated;
    await writeFallbackDeadlines(existing);
    return updated;
  }

  if (fetchErr || !existingRow) {
    throw new Error(fetchErr?.message ?? "Deadline not found.");
  }

  const normalized = normalizeDeadlineRow(existingRow as DeadlineRow);
  if (!canViewDeadline(profile, normalized)) {
    throw new Error("Forbidden: you cannot update this team's deadline.");
  }

  const { data, error } = await supabase
    .from("event_deadlines")
    .update({
      status_note: statusNote.trim(),
      updated_by: profile.id,
      updated_by_name: profile.username,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return normalizeDeadlineRow(data as DeadlineRow);
}

export async function toggleDeadlineChecklistItem(
  deadlineId: string,
  itemId: string,
  done: boolean,
): Promise<DeadlineRow> {
  const profile = await requireRole(ALL_ROLES, { redirectOnFail: false });
  const supabase = await createClient();

  const { data: existingRow, error: fetchErr } = await supabase
    .from("event_deadlines")
    .select("*")
    .eq("id", deadlineId)
    .maybeSingle();

  if (fetchErr && isMissingTableError(fetchErr.message)) {
    const existing = await readFallbackDeadlines();
    const idx = existing.findIndex((d) => d.id === deadlineId);
    if (idx === -1) throw new Error("Deadline not found.");
    if (!canViewDeadline(profile, existing[idx])) {
      throw new Error("Forbidden: you cannot update this team's deadline.");
    }
    const nextChecklist = existing[idx].checklist.map((item) =>
      item.id === itemId ? { ...item, done } : item,
    );
    const updated: DeadlineRow = {
      ...existing[idx],
      checklist: nextChecklist,
      updated_by: profile.id,
      updated_by_name: profile.username,
      updated_at: new Date().toISOString(),
    };
    existing[idx] = updated;
    await writeFallbackDeadlines(existing);
    return updated;
  }

  if (fetchErr || !existingRow) {
    throw new Error(fetchErr?.message ?? "Deadline not found.");
  }

  const normalized = normalizeDeadlineRow(existingRow as DeadlineRow);
  if (!canViewDeadline(profile, normalized)) {
    throw new Error("Forbidden: you cannot update this team's deadline.");
  }

  const nextChecklist = normalized.checklist.map((item) =>
    item.id === itemId ? { ...item, done } : item,
  );

  const { data, error } = await supabase
    .from("event_deadlines")
    .update({
      checklist: nextChecklist,
      updated_by: profile.id,
      updated_by_name: profile.username,
    })
    .eq("id", deadlineId)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return normalizeDeadlineRow(data as DeadlineRow);
}

export async function deleteDeadline(id: string): Promise<void> {
  const profile = await requireRole(ALL_ROLES, { redirectOnFail: false });
  if (!canAssignDeadlines(profile.role)) {
    throw new Error("Forbidden: insufficient permissions.");
  }

  const supabase = await createClient();
  const { data: existingRow, error: fetchErr } = await supabase
    .from("event_deadlines")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr && isMissingTableError(fetchErr.message)) {
    const existing = await readFallbackDeadlines();
    const target = existing.find((d) => d.id === id);
    if (target && isHeadRole(profile.role) && target.team !== getRoleTeam(profile.role)) {
      throw new Error("Team Heads can only delete deadlines for their own team.");
    }
    await writeFallbackDeadlines(existing.filter((d) => d.id !== id));
    return;
  }

  if (fetchErr) throw new Error(fetchErr.message);
  if (
    existingRow &&
    isHeadRole(profile.role) &&
    (existingRow as DeadlineRow).team !== getRoleTeam(profile.role)
  ) {
    throw new Error("Team Heads can only delete deadlines for their own team.");
  }

  const { error } = await supabase.from("event_deadlines").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
