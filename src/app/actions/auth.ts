"use server";

import { redirect } from "next/navigation";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { getDefaultHomePath } from "@/lib/roles";
import { roleSchema } from "@/lib/schemas";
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

function getTrustedOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }
  throw new Error("NEXT_PUBLIC_SITE_URL is not configured.");
}

export async function signInWithIdentifier(identifier: string, password: string) {
  const email = await resolveEmail(identifier);
  if (!email) {
    return { error: "Invalid username, email, or password.", redirectTo: null };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "Invalid username, email, or password.", redirectTo: null };
  }

  let redirectTo = "/";
  if (data.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();
    const parsedRole = roleSchema.safeParse(profile?.role);
    if (parsedRole.success) {
      redirectTo = getDefaultHomePath(parsedRole.data);
    }
  }

  return { error: null, redirectTo };
}

export async function sendPasswordReset(identifier: string) {
  const email = await resolveEmail(identifier);
  if (!email) {
    return { error: null };
  }

  try {
    const origin = getTrustedOrigin();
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
