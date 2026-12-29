"use server";

import { requireRole } from "@/lib/auth";
import {
  BRANCH_ALIASES,
  DB_TABLES,
  MEMBERSHIP_API_BASE,
  MEMBERSHIP_ENDPOINTS,
  ROLE_GROUPS,
  STANDARD_DEPARTMENTS,
} from "@/lib/constants";
import { isMissingTableError } from "@/lib/crud";
import { createClient } from "@/lib/supabase/server";

export interface RegistrationDeptRow {
  department: string;
  year1: number;
  year2: number;
  year3: number;
  year4: number;
  year5: number;
}

export interface RawStudentMembership {
  id: string;
  name: string;
  branch: string;
  year: string;
  dateTaken: string;
}

export interface LiveMembershipData {
  totalCount: number;
  reportDate: string;
  updatedAtIso: string;
  rows: RegistrationDeptRow[];
  unbucketedCount: number;
  error?: string;
}

export interface LiveMembershipStudentsData {
  students: RawStudentMembership[];
  updatedAtIso: string;
  error?: string;
}

export interface AthenaEventRegRow {
  id: string;
  eventName: string;
  count: number;
  updatedBy?: string;
  updatedAt?: string;
}

/** Parses an arbitrary timestamp safely, returning null for missing or invalid dates. */
function parseTimestamp(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const str = String(raw).trim();
  if (!str) return null;
  const ms = Date.parse(str);
  return Number.isFinite(ms) ? ms : null;
}

/** Resolves server-side API key header; fails closed when unconfigured. */
function getMembershipAuthHeaders(): Record<string, string> {
  const apiKey = process.env.MEMBERSHIP_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "MEMBERSHIP_API_KEY is not configured in server environment variables. Add the shared secret matching membership25-backend ADMIN_API_KEY.",
    );
  }
  return { "X-API-Key": apiKey };
}

/** Resolves MEMBERSHIP_API_URL when configured, validating protocol and falling back to default. */
function resolveMembershipApiBase(): string {
  const raw = process.env.MEMBERSHIP_API_URL?.trim();
  const candidate = raw && raw.length > 0 ? raw : MEMBERSHIP_API_BASE;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Invalid MEMBERSHIP_API_URL configuration.");
  }
  const isLocalHttp =
    parsed.protocol === "http:" &&
    process.env.NODE_ENV !== "production" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error("MEMBERSHIP_API_URL must use HTTPS.");
  }
  return parsed.toString().replace(/\/+$/, "");
}

/** Formats a Date or ISO timestamp into DD/MM/YYYY. */
function formatDDMMYYYY(input: Date | string): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = String(d.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

/** Creates an empty department summary table with zeroed year counts. */
function buildEmptyRows(): RegistrationDeptRow[] {
  return STANDARD_DEPARTMENTS.map((department) => ({
    department,
    year1: 0,
    year2: 0,
    year3: 0,
    year4: 0,
    year5: 0,
  }));
}

function normalizeDepartment(raw: unknown): string {
  const key = String(raw ?? "")
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!key) return "Other";
  return BRANCH_ALIASES[key] ?? String(raw).trim();
}

type YearField = "year1" | "year2" | "year3" | "year4" | "year5";

function normalizeYearField(raw: unknown, department: string): YearField | null {
  const str = String(raw ?? "").toLowerCase().trim();
  if (!str) return null;
  if (/\b(1|1st|first|s1|s2)\b/.test(str)) return "year1";
  if (/\b(2|2nd|second|s3|s4)\b/.test(str)) return "year2";
  if (/\b(3|3rd|third|s5|s6)\b/.test(str)) return "year3";
  if (/\b(4|4th|fourth|s7|s8)\b/.test(str)) return "year4";
  if (/\b(5|5th|fifth|s9|s10)\b/.test(str)) return department === "Arch" ? "year5" : null;
  return null;
}

/** Aggregates raw /api/getmembers records into PII-free department-by-year counts. */
function aggregateMembersToStats(
  rawMembers: Array<{ branch?: unknown; year?: unknown; createdAt?: unknown }>,
  now: Date,
): LiveMembershipData {
  const rowMap = new Map<string, RegistrationDeptRow>();
  for (const row of buildEmptyRows()) {
    rowMap.set(row.department, row);
  }

  let latestMs: number | null = null;
  let unbucketedCount = 0;

  for (const member of rawMembers) {
    const ms = parseTimestamp(member.createdAt);
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms;
    }

    const dept = normalizeDepartment(member.branch);
    const yearField = normalizeYearField(member.year, dept);
    if (!yearField) {
      unbucketedCount += 1;
      continue;
    }

    let row = rowMap.get(dept);
    if (!row) {
      row = { department: dept, year1: 0, year2: 0, year3: 0, year4: 0, year5: 0 };
      rowMap.set(dept, row);
    }
    row[yearField] += 1;
  }

  const updatedAtIso = latestMs !== null ? new Date(latestMs).toISOString() : now.toISOString();
  return {
    totalCount: rawMembers.length,
    reportDate: formatDDMMYYYY(updatedAtIso),
    updatedAtIso,
    rows: Array.from(rowMap.values()),
    unbucketedCount,
  };
}

interface BackendStatsPayload {
  total?: unknown;
  updatedAt?: unknown;
  unbucketedCount?: unknown;
  byDepartmentAndYear?: Array<{
    department?: unknown;
    year1?: unknown;
    year2?: unknown;
    year3?: unknown;
    year4?: unknown;
    year5?: unknown;
  }>;
}

/** Fetches PII-free aggregate membership statistics (uses /api/getstats, falls back to aggregating /api/getmembers). */
export async function fetchLiveMembershipData(): Promise<LiveMembershipData> {
  await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const now = new Date();

  try {
    const baseUrl = resolveMembershipApiBase();
    const authHeaders = getMembershipAuthHeaders();
    const res = await fetch(`${baseUrl}${MEMBERSHIP_ENDPOINTS.stats}`, {
      method: "GET",
      headers: authHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 401) {
      throw new Error("Membership API rejected MEMBERSHIP_API_KEY (HTTP 401).");
    }
    if (res.status === 503) {
      throw new Error("Membership API is unavailable or misconfigured (HTTP 503). Check ADMIN_API_KEY and Upstash Redis.");
    }

    if (res.ok) {
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const payload = (await res.json()) as BackendStatsPayload;
        if (payload && Array.isArray(payload.byDepartmentAndYear)) {
          const rows: RegistrationDeptRow[] = payload.byDepartmentAndYear.map((r) => ({
            department: String(r.department ?? "Other"),
            year1: Math.max(0, Math.floor(Number(r.year1) || 0)),
            year2: Math.max(0, Math.floor(Number(r.year2) || 0)),
            year3: Math.max(0, Math.floor(Number(r.year3) || 0)),
            year4: Math.max(0, Math.floor(Number(r.year4) || 0)),
            year5: Math.max(0, Math.floor(Number(r.year5) || 0)),
          }));

          const totalCount = Math.max(0, Math.floor(Number(payload.total) || 0));
          const unbucketedCount = Math.max(0, Math.floor(Number(payload.unbucketedCount) || 0));
          const updatedAtIso =
            typeof payload.updatedAt === "string" && parseTimestamp(payload.updatedAt) !== null
              ? payload.updatedAt
              : now.toISOString();

          return {
            totalCount,
            reportDate: formatDDMMYYYY(updatedAtIso),
            updatedAtIso,
            rows: rows.length > 0 ? rows : buildEmptyRows(),
            unbucketedCount,
          };
        }
      }
    } else if (res.status !== 404) {
      throw new Error(`Membership stats API returned HTTP ${res.status}.`);
    }

    // Fallback: backend deployment does not expose /api/getstats yet — aggregate /api/getmembers server-side (PII-free output).
    const membersRes = await fetch(`${baseUrl}${MEMBERSHIP_ENDPOINTS.members}`, {
      method: "GET",
      headers: authHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (membersRes.status === 401) {
      throw new Error("Membership API rejected MEMBERSHIP_API_KEY (HTTP 401).");
    }
    if (membersRes.status === 503) {
      throw new Error("Membership API is unavailable or misconfigured (HTTP 503). Check ADMIN_API_KEY and Upstash Redis.");
    }
    if (!membersRes.ok) {
      throw new Error(`Membership API returned HTTP ${membersRes.status}.`);
    }

    const rawMembers = (await membersRes.json()) as Array<{
      branch?: unknown;
      year?: unknown;
      createdAt?: unknown;
    }>;

    if (!Array.isArray(rawMembers)) {
      throw new Error("Unexpected response format from membership backend.");
    }

    return aggregateMembersToStats(rawMembers, now);
  } catch (err) {
    return {
      totalCount: 0,
      reportDate: formatDDMMYYYY(now),
      updatedAtIso: now.toISOString(),
      rows: buildEmptyRows(),
      unbucketedCount: 0,
      error: err instanceof Error ? err.message : "Failed to fetch membership statistics.",
    };
  }
}

/**
 * Fetches minimal student list (_id, name, branch, year, createdAt) on demand
 * from authenticated /api/getmembers when the user opens the Student Wise view.
 */
export async function fetchLiveMembershipStudents(): Promise<LiveMembershipStudentsData> {
  await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const now = new Date();

  try {
    const baseUrl = resolveMembershipApiBase();
    const authHeaders = getMembershipAuthHeaders();
    const res = await fetch(`${baseUrl}${MEMBERSHIP_ENDPOINTS.members}`, {
      method: "GET",
      headers: authHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 401) {
      throw new Error("Membership API rejected MEMBERSHIP_API_KEY (HTTP 401).");
    }
    if (res.status === 503) {
      throw new Error("Membership API is unavailable or misconfigured (HTTP 503). Check ADMIN_API_KEY and Upstash Redis.");
    }
    if (!res.ok) {
      throw new Error(`Membership API returned HTTP ${res.status}.`);
    }

    const rawMembers = (await res.json()) as Array<{
      _id?: unknown;
      name?: unknown;
      branch?: unknown;
      year?: unknown;
      createdAt?: unknown;
    }>;

    if (!Array.isArray(rawMembers)) {
      throw new Error("Unexpected response format from membership backend.");
    }

    const students: RawStudentMembership[] = rawMembers
      .map((m, idx) => {
        const sortTime = parseTimestamp(m.createdAt);
        return {
          idx,
          sortTime,
          student: {
            id: String(m._id ?? idx),
            name: String(m.name ?? "Unknown").trim(),
            branch: String(m.branch ?? "—").trim(),
            year: String(m.year ?? "—").trim(),
            dateTaken: sortTime !== null ? formatDDMMYYYY(new Date(sortTime)) : "—",
          } satisfies RawStudentMembership,
        };
      })
      .sort((a, b) => {
        if (a.sortTime !== null && b.sortTime !== null) {
          return b.sortTime - a.sortTime || a.idx - b.idx;
        }
        if (a.sortTime !== null) return -1;
        if (b.sortTime !== null) return 1;
        return a.idx - b.idx;
      })
      .map((entry) => entry.student);

    return { students, updatedAtIso: now.toISOString() };
  } catch (err) {
    return {
      students: [],
      updatedAtIso: now.toISOString(),
      error: err instanceof Error ? err.message : "Failed to fetch student list.",
    };
  }
}

interface AthenaRegDbRow {
  id: string;
  event_name: string;
  count: number;
  updated_by: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

function mapAthenaRegRow(row: AthenaRegDbRow): AthenaEventRegRow {
  return {
    id: row.id,
    eventName: row.event_name,
    count: Math.max(0, Math.floor(Number(row.count) || 0)),
    updatedBy: row.updated_by_name ?? undefined,
    updatedAt: row.updated_at,
  };
}

function assertAthenaRegsError(message: string): never {
  if (isMissingTableError(message)) {
    throw new Error(
      "Athena registrations table (ISTE-005) is not migrated yet. Apply supabase/migrations/202612290002_athena_registrations_table.sql first.",
    );
  }
  throw new Error(message);
}

/** Lists Athena event registration counts from PostgreSQL (single source of truth). */
export async function fetchAthenaEventRegs(): Promise<AthenaEventRegRow[]> {
  await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(DB_TABLES.athenaRegs)
    .select("id,event_name,count,updated_by,updated_by_name,created_at,updated_at")
    .order("created_at", { ascending: true });

  if (error) assertAthenaRegsError(error.message);
  return ((data ?? []) as AthenaRegDbRow[]).map(mapAthenaRegRow);
}

/** Adds a new Athena event entry to PostgreSQL (duplicate names rejected by unique index). */
export async function addAthenaRegEvent(eventName: string): Promise<AthenaEventRegRow> {
  const profile = await requireRole(ROLE_GROUPS.REG_ADMIN, { redirectOnFail: false });
  const cleanName = eventName.trim();
  if (!cleanName) throw new Error("Event name is required.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from(DB_TABLES.athenaRegs)
    .insert({
      event_name: cleanName,
      count: 0,
      updated_by: profile.id,
      updated_by_name: profile.username,
    })
    .select("id,event_name,count,updated_by,updated_by_name,created_at,updated_at")
    .single();

  if (error) {
    if (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message)) {
      throw new Error(`An Athena event named "${cleanName}" already exists.`);
    }
    assertAthenaRegsError(error.message);
  }
  return mapAthenaRegRow(data as AthenaRegDbRow);
}

/**
 * Updates the registration count atomically with optimistic concurrency control.
 * When expectedUpdatedAt is supplied, conflicting simultaneous edits fail safely
 * instead of silently overwriting another team member's update.
 */
export async function updateAthenaRegCount(
  id: string,
  count: number,
  expectedUpdatedAt?: string,
): Promise<AthenaEventRegRow> {
  const profile = await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const parsed = Number(count);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error("Registration count must be a non-negative whole number.");
  }

  const supabase = await createClient();
  let query = supabase
    .from(DB_TABLES.athenaRegs)
    .update({
      count: parsed,
      updated_by: profile.id,
      updated_by_name: profile.username,
    })
    .eq("id", id);

  if (expectedUpdatedAt) {
    query = query.eq("updated_at", expectedUpdatedAt);
  }

  const { data, error } = await query
    .select("id,event_name,count,updated_by,updated_by_name,created_at,updated_at")
    .maybeSingle();

  if (error) assertAthenaRegsError(error.message);
  if (!data) {
    throw new Error(
      "Conflict: this event was updated or removed by another team member. Refresh to get the latest count before retrying.",
    );
  }
  return mapAthenaRegRow(data as AthenaRegDbRow);
}

/** Deletes an Athena event registration tracker entry from PostgreSQL. */
export async function deleteAthenaRegEvent(id: string): Promise<void> {
  await requireRole(ROLE_GROUPS.REG_ADMIN, { redirectOnFail: false });
  const supabase = await createClient();
  const { error } = await supabase.from(DB_TABLES.athenaRegs).delete().eq("id", id);
  if (error) assertAthenaRegsError(error.message);
}