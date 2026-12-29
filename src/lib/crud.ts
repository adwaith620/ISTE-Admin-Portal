import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { mutatePrivateJson, readPrivateJson } from "@/lib/portal-storage";
import { createClient } from "@/lib/supabase/server";

type FilterValue = string | number | boolean;

export interface CrudFallbackConfig<T> {
  storagePath: string;
  defaultData: T[];
  idKey?: keyof T;
}

/** Detects PostgREST missing-table errors so JSON fallback can activate when unmigrated. */
export function isMissingTableError(message: string): boolean {
  return /Could not find the table|relation .* does not exist/i.test(message);
}

/** Detects missing-column errors so legacy schema payloads can retry safely. */
export function isMissingColumnError(message: string): boolean {
  return /column .* of relation .* does not exist|Could not find the .* column/i.test(message);
}

/** Deletes deduplicated non-empty object paths from a Supabase storage bucket. */
export async function removeStorageObjects(
  paths: Array<string | null | undefined>,
  bucket: string = STORAGE_BUCKETS.publicMedia,
  client?: SupabaseClient,
): Promise<void> {
  const unique = Array.from(new Set(paths.filter((p): p is string => Boolean(p && p.trim()))));
  if (unique.length === 0) return;
  const supabase = client ?? (await createClient());
  await supabase.storage.from(bucket).remove(unique);
}

/** Deletes candidate storage paths only when no committed record references them. */
export async function cleanupUnreferencedStoragePaths(options: {
  table: string;
  column: string;
  candidatePaths: string[];
  bucket?: string;
  fallback?: { storagePath: string; defaultData: Array<Record<string, unknown>> };
  client?: SupabaseClient;
}): Promise<{ removed: string[]; retained: string[] }> {
  const unique = Array.from(new Set(options.candidatePaths.filter((p) => Boolean(p && p.trim()))));
  if (unique.length === 0) return { removed: [], retained: [] };

  const supabase = options.client ?? (await createClient());
  const referenced = new Set<string>();

  const { data, error } = await supabase.from(options.table).select(options.column);
  if (error) {
    if (options.fallback && isMissingTableError(error.message)) {
      const stored = await readPrivateJson<Array<Record<string, unknown>>>(
        options.fallback.storagePath,
        options.fallback.defaultData,
      );
      if (Array.isArray(stored)) {
        for (const row of stored) {
          const val = row?.[options.column];
          if (typeof val === "string" && val.trim()) referenced.add(val);
        }
      }
    } else {
      throw new Error(error.message);
    }
  } else {
    for (const row of (data ?? []) as unknown as Array<Record<string, unknown>>) {
      const val = row?.[options.column];
      if (typeof val === "string" && val.trim()) referenced.add(val);
    }
  }

  const removed = unique.filter((p) => !referenced.has(p));
  const retained = unique.filter((p) => referenced.has(p));
  await removeStorageObjects(removed, options.bucket ?? STORAGE_BUCKETS.publicMedia, supabase);
  return { removed, retained };
}

/** Lists records from a Supabase table with optional filters, sorting, normalization, and JSON fallback. */
export async function listRecords<T>(options: {
  table: string;
  select?: string;
  filters?: Record<string, FilterValue>;
  orderBy?: { column: string; ascending?: boolean };
  normalize?: (row: T) => T;
  fallback?: CrudFallbackConfig<T>;
  client?: SupabaseClient;
}): Promise<T[]> {
  const supabase = options.client ?? (await createClient());
  let query = supabase.from(options.table).select(options.select ?? "*");

  if (options.filters) {
    for (const [col, val] of Object.entries(options.filters)) {
      query = query.eq(col, val);
    }
  }
  if (options.orderBy) {
    query = query.order(options.orderBy.column, {
      ascending: options.orderBy.ascending ?? true,
    });
  }

  const { data, error } = await query;
  const normalize = options.normalize ?? ((r: T) => r);

  if (error) {
    if (options.fallback && isMissingTableError(error.message)) {
      const stored = await readPrivateJson<T[]>(
        options.fallback.storagePath,
        options.fallback.defaultData,
      );
      return Array.isArray(stored) ? stored.map(normalize) : [];
    }
    throw new Error(error.message);
  }

  return ((data ?? []) as T[]).map(normalize);
}

/** Inserts a record into a Supabase table with optional legacy-column retry and JSON fallback. */
export async function createRecord<T>(options: {
  table: string;
  payload: Record<string, unknown>;
  fallbackPayload?: Record<string, unknown>;
  select?: string;
  normalize?: (row: T) => T;
  fallback?: CrudFallbackConfig<T> & { buildRow: () => T; prepend?: boolean };
  client?: SupabaseClient;
}): Promise<T> {
  const supabase = options.client ?? (await createClient());
  const selectCols = options.select ?? "*";
  const normalize = options.normalize ?? ((r: T) => r);

  let { data, error } = await supabase
    .from(options.table)
    .insert(options.payload)
    .select(selectCols)
    .single();

  if (error && options.fallbackPayload && isMissingColumnError(error.message)) {
    const retry = await supabase
      .from(options.table)
      .insert(options.fallbackPayload)
      .select(selectCols)
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (options.fallback && isMissingTableError(error.message)) {
      const row = options.fallback.buildRow();
      return mutatePrivateJson<T[], T>(
        options.fallback.storagePath,
        options.fallback.defaultData,
        (current) => {
          const list = Array.isArray(current) ? current.map(normalize) : [];
          return {
            next: options.fallback?.prepend ? [row, ...list] : [...list, row],
            result: row,
          };
        },
      );
    }
    throw new Error(error.message);
  }

  return normalize(data as T);
}

/** Updates a matching record in Supabase with optional authorization, legacy retry, and JSON fallback. */
export async function updateRecord<T>(options: {
  table: string;
  match: Record<string, FilterValue>;
  payload: Record<string, unknown> | ((existing: T) => Record<string, unknown>);
  fallbackPayload?: Record<string, unknown>;
  select?: string;
  authorize?: (existing: T) => void;
  normalize?: (row: T) => T;
  fallback?: CrudFallbackConfig<T> & {
    idKey: keyof T;
    idValue: FilterValue;
    apply: (existing: T) => T;
  };
  notFoundMessage?: string;
  client?: SupabaseClient;
}): Promise<T> {
  const supabase = options.client ?? (await createClient());
  const selectCols = options.select ?? "*";
  const normalize = options.normalize ?? ((r: T) => r);

  let existing: T | null = null;
  if (options.authorize || typeof options.payload === "function") {
    let fetchQuery = supabase.from(options.table).select(selectCols);
    for (const [col, val] of Object.entries(options.match)) {
      fetchQuery = fetchQuery.eq(col, val);
    }
    const { data: existingRow, error: fetchErr } = await fetchQuery.maybeSingle();

    if (fetchErr && options.fallback && isMissingTableError(fetchErr.message)) {
      return mutatePrivateJson<T[], T>(
        options.fallback.storagePath,
        options.fallback.defaultData,
        (current) => {
          const list = (Array.isArray(current) ? current : []).map(normalize);
          const idx = list.findIndex((item) => item[options.fallback!.idKey] === options.fallback!.idValue);
          if (idx === -1) throw new Error(options.notFoundMessage ?? "Record not found.");
          options.authorize?.(list[idx]);
          const updated = normalize(options.fallback!.apply(list[idx]));
          list[idx] = updated;
          return { next: list, result: updated };
        },
      );
    }

    if (fetchErr || !existingRow) {
      throw new Error(fetchErr?.message ?? options.notFoundMessage ?? "Record not found.");
    }
    existing = normalize(existingRow as T);
    options.authorize?.(existing);
  }

  const resolvedPayload =
    typeof options.payload === "function" ? options.payload(existing as T) : options.payload;

  const applyFilters = (q: ReturnType<ReturnType<SupabaseClient["from"]>["update"]>) => {
    let next = q;
    for (const [col, val] of Object.entries(options.match)) {
      next = next.eq(col, val);
    }
    return next;
  };

  let { data, error } = await applyFilters(
    supabase.from(options.table).update(resolvedPayload),
  )
    .select(selectCols)
    .single();

  if (error && options.fallbackPayload && isMissingColumnError(error.message)) {
    const retry = await applyFilters(
      supabase.from(options.table).update(options.fallbackPayload),
    )
      .select(selectCols)
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (options.fallback && isMissingTableError(error.message)) {
      return mutatePrivateJson<T[], T>(
        options.fallback.storagePath,
        options.fallback.defaultData,
        (current) => {
          const list = (Array.isArray(current) ? current : []).map(normalize);
          const idx = list.findIndex((item) => item[options.fallback!.idKey] === options.fallback!.idValue);
          if (idx === -1) throw new Error(options.notFoundMessage ?? "Record not found.");
          options.authorize?.(list[idx]);
          const updated = normalize(options.fallback!.apply(list[idx]));
          list[idx] = updated;
          return { next: list, result: updated };
        },
      );
    }
    throw new Error(error.message);
  }

  return normalize(data as T);
}

/** Deletes a matching record from Supabase with optional authorization, storage cleanup, and JSON fallback. */
export async function deleteRecord<T>(options: {
  table: string;
  match: Record<string, FilterValue>;
  authorize?: (existing: T) => void;
  getCleanupPaths?: (existing: T) => Array<string | null | undefined>;
  storageBucket?: string;
  normalize?: (row: T) => T;
  fallback?: CrudFallbackConfig<T> & {
    idKey: keyof T;
    idValue: FilterValue;
  };
  client?: SupabaseClient;
}): Promise<void> {
  const supabase = options.client ?? (await createClient());
  const normalize = options.normalize ?? ((r: T) => r);
  let existing: T | null = null;

  if (options.authorize || options.getCleanupPaths) {
    let fetchQuery = supabase.from(options.table).select("*");
    for (const [col, val] of Object.entries(options.match)) {
      fetchQuery = fetchQuery.eq(col, val);
    }
    const { data: existingRow, error: fetchErr } = await fetchQuery.maybeSingle();

    if (fetchErr && options.fallback && isMissingTableError(fetchErr.message)) {
      const paths = await mutatePrivateJson<T[], Array<string | null | undefined>>(
        options.fallback.storagePath,
        options.fallback.defaultData,
        (current) => {
          const list = (Array.isArray(current) ? current : []).map(normalize);
          const target = list.find((item) => item[options.fallback!.idKey] === options.fallback!.idValue);
          if (target) options.authorize?.(target);
          return {
            next: list.filter((item) => item[options.fallback!.idKey] !== options.fallback!.idValue),
            result: target && options.getCleanupPaths ? options.getCleanupPaths(target) : [],
          };
        },
      );
      await removeStorageObjects(paths, options.storageBucket, supabase);
      return;
    }

    if (fetchErr) throw new Error(fetchErr.message);
    if (existingRow) {
      existing = normalize(existingRow as T);
      options.authorize?.(existing);
    }
  }

  let delQuery = supabase.from(options.table).delete();
  for (const [col, val] of Object.entries(options.match)) {
    delQuery = delQuery.eq(col, val);
  }
  const { error } = await delQuery;

  if (error) {
    if (options.fallback && isMissingTableError(error.message)) {
      await mutatePrivateJson<T[], void>(
        options.fallback.storagePath,
        options.fallback.defaultData,
        (current) => {
          const list = (Array.isArray(current) ? current : []).map(normalize);
          const target = list.find((item) => item[options.fallback!.idKey] === options.fallback!.idValue);
          if (target) options.authorize?.(target);
          return {
            next: list.filter((item) => item[options.fallback!.idKey] !== options.fallback!.idValue),
            result: undefined,
          };
        },
      );
      return;
    }
    throw new Error(error.message);
  }

  if (existing && options.getCleanupPaths) {
    await removeStorageObjects(options.getCleanupPaths(existing), options.storageBucket, supabase);
  }
}
