import { cache } from "react";
import { redirect } from "next/navigation";
import { getDefaultHomePath } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { ProfileRow, UserRole } from "@/lib/schemas";

export const getCurrentProfile = cache(async (): Promise<ProfileRow | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, username, email, role, created_at")
    .eq("id", user.id)
    .single();

  return (data as ProfileRow | null) ?? null;
});

export async function requireRole(
  allowedRoles: UserRole[],
  options: { redirectOnFail?: boolean } = { redirectOnFail: true },
): Promise<ProfileRow> {
  const profile = await getCurrentProfile();

  if (!profile) {
    if (options.redirectOnFail) redirect("/login");
    throw new Error("Authentication required.");
  }

  if (!allowedRoles.includes(profile.role)) {
    if (options.redirectOnFail) redirect(getDefaultHomePath(profile.role));
    throw new Error("Forbidden: insufficient permissions.");
  }

  return profile;
}
