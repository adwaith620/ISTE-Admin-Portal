"use server";

import { requireRole } from "@/lib/auth";
import { DB_TABLES, R, ROLE_GROUPS } from "@/lib/constants";
import { listRecords, updateRecord } from "@/lib/crud";
import {
  createMemberSchema,
  roleSchema,
  type CreateMemberValues,
  type ProfileRow,
  type UserRole,
} from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/server";

const PROFILE_COLUMNS = "id, username, email, role, created_at";

/** Lists all portal member profiles ordered by creation date. */
export async function fetchTeamMembers(): Promise<ProfileRow[]> {
  await requireRole(ROLE_GROUPS.ADMIN, { redirectOnFail: false });
  return listRecords<ProfileRow>({
    table: DB_TABLES.profiles,
    select: PROFILE_COLUMNS,
    orderBy: { column: "created_at", ascending: true },
    client: createAdminClient(),
  });
}

/** Creates an Auth user and matching profile row for a new portal member. */
export async function createTeamMember(input: CreateMemberValues): Promise<ProfileRow> {
  await requireRole(ROLE_GROUPS.ADMIN, { redirectOnFail: false });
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
    .from(DB_TABLES.profiles)
    .insert({
      id: created.user.id,
      username: parsed.username,
      email: parsed.email,
      role: parsed.role,
    })
    .select(PROFILE_COLUMNS)
    .single();

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    throw new Error(profileError.message);
  }

  return profile as ProfileRow;
}

/** Updates a portal member's role while preventing self-demotion from admin. */
export async function updateMemberRole(id: string, role: UserRole): Promise<ProfileRow> {
  const current = await requireRole(ROLE_GROUPS.ADMIN, { redirectOnFail: false });
  const parsedRole = roleSchema.parse(role);
  if (current.id === id && parsedRole !== R.a) {
    throw new Error("You cannot remove your own admin role.");
  }

  return updateRecord<ProfileRow>({
    table: DB_TABLES.profiles,
    match: { id },
    payload: { role: parsedRole },
    select: PROFILE_COLUMNS,
    notFoundMessage: "Member not found.",
    client: createAdminClient(),
  });
}

/** Deletes a portal member's auth account and cascaded profile row. */
export async function deleteTeamMember(id: string): Promise<void> {
  const current = await requireRole(ROLE_GROUPS.ADMIN, { redirectOnFail: false });
  if (current.id === id) {
    throw new Error("You cannot delete your own account.");
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) throw new Error(error.message);
}
