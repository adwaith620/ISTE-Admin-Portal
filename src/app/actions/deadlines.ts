"use server";

import { requireRole } from "@/lib/auth";
import {
  createDeadlineSchema,
  type CreateDeadlineValues,
  type DeadlineRow,
} from "@/lib/schemas";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const STORAGE_FALLBACK_PATH = "_portal/deadlines.json";

function isMissingTableError(message: string): boolean {
  return /Could not find the table|relation .* does not exist/i.test(message);
}

async function readFallbackDeadlines(): Promise<DeadlineRow[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("event-posters")
    .download(STORAGE_FALLBACK_PATH);

  if (error || !data) return [];
  try {
    const text = await data.text();
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? (parsed as DeadlineRow[]) : [];
  } catch {
    return [];
  }
}

async function writeFallbackDeadlines(rows: DeadlineRow[]): Promise<void> {
  const admin = createAdminClient();
  const blob = new Blob([JSON.stringify(rows)], { type: "application/json" });
  const { error } = await admin.storage
    .from("event-posters")
    .upload(STORAGE_FALLBACK_PATH, blob, {
      contentType: "application/json",
      upsert: true,
    });
  if (error) throw new Error(error.message);
}

export async function fetchDeadlines(): Promise<DeadlineRow[]> {
  await requireRole(["admin", "pr", "tech", "finance", "member"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("event_deadlines")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTableError(error.message)) {
      return readFallbackDeadlines();
    }
    return [];
  }
  return (data ?? []) as DeadlineRow[];
}

export async function createDeadline(input: CreateDeadlineValues): Promise<DeadlineRow> {
  const profile = await requireRole(["admin"], { redirectOnFail: false });
  const parsed = createDeadlineSchema.parse(input);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("event_deadlines")
    .insert({
      event_title: parsed.event_title,
      team: parsed.team,
      task_title: parsed.task_title,
      due_date: parsed.due_date,
      status_note: "",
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
  return data as DeadlineRow;
}

export async function updateDeadlineStatus(id: string, statusNote: string): Promise<DeadlineRow> {
  const profile = await requireRole(["admin", "pr", "tech", "finance", "member"], {
    redirectOnFail: false,
  });
  const supabase = await createClient();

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

  if (error) {
    if (isMissingTableError(error.message)) {
      const existing = await readFallbackDeadlines();
      const idx = existing.findIndex((d) => d.id === id);
      if (idx === -1) throw new Error("Deadline not found.");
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
    throw new Error(error.message);
  }
  return data as DeadlineRow;
}

export async function deleteDeadline(id: string): Promise<void> {
  await requireRole(["admin"], { redirectOnFail: false });
  const supabase = await createClient();

  const { error } = await supabase.from("event_deadlines").delete().eq("id", id);
  if (error) {
    if (isMissingTableError(error.message)) {
      const existing = await readFallbackDeadlines();
      await writeFallbackDeadlines(existing.filter((d) => d.id !== id));
      return;
    }
    throw new Error(error.message);
  }
}
