"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendPasswordResetEmail } from "@/lib/mailer";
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

async function getServerOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto") ?? (isLocal ? "http" : "https");
  return `${proto}://${host}`;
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

export async function sendPasswordReset(identifier: string) {
  const email = await resolveEmail(identifier);
  if (!email) {
    return { error: "No account found for that username or email." };
  }

  try {
    const origin = await getServerOrigin();
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      },
    });

    if (error || !data?.properties?.hashed_token) {
      return { error: error?.message ?? "Failed to generate reset link." };
    }

    const resetUrl = `${origin}/auth/callback?token_hash=${encodeURIComponent(
      data.properties.hashed_token,
    )}&type=recovery&next=/reset-password`;

    await sendPasswordResetEmail(email, resetUrl);
    return { error: null };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Failed to send reset email.",
    };
  }
}

export async function updatePasswordAction(newPassword: string) {
  if (!newPassword || newPassword.length < 6) {
    return { error: "Password must be at least 6 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Your reset session has expired. Please request a new reset link." };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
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
