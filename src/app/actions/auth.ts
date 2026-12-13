"use server";

import { redirect } from "next/navigation";
import { createAdminClient, createClient } from "@/lib/supabase/server";

async function resolveEmail(identifier: string): Promise<string | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) return trimmed;

  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("email")
    .ilike("username", trimmed)
    .maybeSingle();

  return data?.email ?? null;
}

export async function signInWithIdentifier(identifier: string, password: string) {
  const email = await resolveEmail(identifier);
  if (!email) {
    return { error: "Invalid username or email." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: error.message };
  }

  return { error: null };
}

export async function sendPasswordReset(identifier: string, origin: string) {
  const email = await resolveEmail(identifier);
  if (!email) {
    return { error: "No account found for that username or email." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/login`,
  });

  if (error) {
    return { error: error.message };
  }

  return { error: null };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
