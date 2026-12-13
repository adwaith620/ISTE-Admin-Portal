"use server";

import { requireRole } from "@/lib/auth";
import {
  createDeadlineSchema,
  type CreateDeadlineValues,
  type DeadlineRow,
} from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export async function fetchDeadlines(): Promise<DeadlineRow[]> {
  await requireRole(["admin", "pr", "tech", "finance", "member"], { redirectOnFail: false });
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("event_deadlines")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return [];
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

  if (error) throw new Error(error.message);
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

  if (error) throw new Error(error.message);
  return data as DeadlineRow;
}

export async function deleteDeadline(id: string): Promise<void> {
  await requireRole(["admin"], { redirectOnFail: false });
  const supabase = await createClient();

  const { error } = await supabase.from("event_deadlines").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
