"use server";

import { requireRole } from "@/lib/auth";
import {
  createMemberSchema,
  roleSchema,
  type CreateMemberValues,
  type ProfileRow,
  type UserRole,
} from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/server";

export async function fetchTeamMembers(): Promise<ProfileRow[]> {
  await requireRole(["admin"], { redirectOnFail: false });
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, username, email, role, created_at")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as ProfileRow[];
}

export async function createTeamMember(input: CreateMemberValues): Promise<ProfileRow> {
  await requireRole(["admin"], { redirectOnFail: false });
  const parsed = createMemberSchema.parse(input);
  const admin = createAdminClient();

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: parsed.email,
    password: parsed.password,
    email_confirm: true,
    user_metadata: { username: parsed.username, role: parsed.role },
  });

  if (authError || !created.user) {
    throw new Error(authError?.message ?? "Failed to create auth user.");
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .insert({
      id: created.user.id,
      username: parsed.username,
      email: parsed.email,
      role: parsed.role,
    })
    .select("id, username, email, role, created_at")
    .single();

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(profileError.message);
  }

  return profile as ProfileRow;
}

export async function updateMemberRole(id: string, role: UserRole): Promise<ProfileRow> {
  const current = await requireRole(["admin"], { redirectOnFail: false });
  const parsedRole = roleSchema.parse(role);
  if (current.id === id && parsedRole !== "admin") {
    throw new Error("You cannot remove your own admin role.");
  }
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("profiles")
    .update({ role: parsedRole })
    .eq("id", id)
    .select("id, username, email, role, created_at")
    .single();

  if (error) throw new Error(error.message);
  return data as ProfileRow;
}

export async function deleteTeamMember(id: string): Promise<void> {
  const current = await requireRole(["admin"], { redirectOnFail: false });
  if (current.id === id) {
    throw new Error("You cannot delete your own account.");
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) throw new Error(error.message);
}
