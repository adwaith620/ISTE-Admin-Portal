import { createAdminClient } from "@/lib/supabase/server";

const PRIVATE_BUCKET = "portal-data";
const LEGACY_PUBLIC_BUCKET = "event-posters";

async function ensurePrivateBucket(): Promise<void> {
  const admin = createAdminClient();
  const { data } = await admin.storage.getBucket(PRIVATE_BUCKET);
  if (!data) {
    await admin.storage.createBucket(PRIVATE_BUCKET, { public: false });
  }
}

export async function readPrivateJson<T>(path: string, fallback: T): Promise<T> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(PRIVATE_BUCKET).download(path);

  if (!error && data) {
    try {
      return JSON.parse(await data.text()) as T;
    } catch {
      return fallback;
    }
  }

  // Migrate once from legacy public bucket if present
  const legacyPath = `_portal/${path}`;
  const { data: legacyData, error: legacyErr } = await admin.storage
    .from(LEGACY_PUBLIC_BUCKET)
    .download(legacyPath);

  if (!legacyErr && legacyData) {
    try {
      const parsed = JSON.parse(await legacyData.text()) as T;
      await writePrivateJson(path, parsed);
      await admin.storage.from(LEGACY_PUBLIC_BUCKET).remove([legacyPath]);
      return parsed;
    } catch {
      return fallback;
    }
  }

  return fallback;
}

export async function writePrivateJson<T>(path: string, payload: T): Promise<void> {
  await ensurePrivateBucket();
  const admin = createAdminClient();
  const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
  const { error } = await admin.storage
    .from(PRIVATE_BUCKET)
    .upload(path, blob, { contentType: "application/json", upsert: true });

  if (error) throw new Error(error.message);
}
