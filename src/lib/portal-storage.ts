import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/server";

const PRIVATE_BUCKET = STORAGE_BUCKETS.privateData;
const LEGACY_PUBLIC_BUCKET = STORAGE_BUCKETS.publicMedia;

const pathQueues = new Map<string, Promise<unknown>>();

function isNotFoundStorageError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { statusCode?: string | number; status?: number; message?: string };
  if (err.statusCode === "404" || err.statusCode === 404 || err.status === 404) return true;
  const msg = err.message ?? "";
  return /not found|no such key|object not found|does not exist/i.test(msg);
}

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
    return JSON.parse(await data.text()) as T;
  }

  if (error && !isNotFoundStorageError(error)) {
    throw new Error(error.message || `Failed to read ${path} from private storage.`);
  }

  // Check legacy public bucket once and migrate with upsert: false
  const legacyPath = `_portal/${path}`;
  const { data: legacyData, error: legacyErr } = await admin.storage
    .from(LEGACY_PUBLIC_BUCKET)
    .download(legacyPath);

  if (!legacyErr && legacyData) {
    const parsed = JSON.parse(await legacyData.text()) as T;
    await ensurePrivateBucket();
    const blob = new Blob([JSON.stringify(parsed)], { type: "application/json" });
    const { error: migrateErr } = await admin.storage
      .from(PRIVATE_BUCKET)
      .upload(path, blob, { contentType: "application/json", upsert: false });

    if (migrateErr) {
      // Another request migrated or wrote concurrently; re-read the private object
      const { data: freshData, error: freshErr } = await admin.storage
        .from(PRIVATE_BUCKET)
        .download(path);
      if (freshErr || !freshData) {
        throw new Error(freshErr?.message || migrateErr.message);
      }
      return JSON.parse(await freshData.text()) as T;
    }

    await admin.storage.from(LEGACY_PUBLIC_BUCKET).remove([legacyPath]);
    return parsed;
  }

  if (legacyErr && !isNotFoundStorageError(legacyErr)) {
    throw new Error(legacyErr.message || `Failed to check legacy storage for ${path}.`);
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

export async function mutatePrivateJson<T, R = T>(
  path: string,
  fallback: T,
  mutator: (current: T) => Promise<{ next: T; result: R }> | { next: T; result: R },
): Promise<R> {
  const prev = pathQueues.get(path) ?? Promise.resolve();
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      const current = await readPrivateJson<T>(path, fallback);
      const { next, result } = await mutator(current);
      await writePrivateJson(path, next);
      return result;
    });

  pathQueues.set(path, run);
  try {
    return await run;
  } finally {
    if (pathQueues.get(path) === run) {
      pathQueues.delete(path);
    }
  }
}
