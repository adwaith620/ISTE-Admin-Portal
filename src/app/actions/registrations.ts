"use server";

import { requireRole } from "@/lib/auth";
import {
  BRANCH_ALIASES,
  MEMBERSHIP_API_BASE,
  MEMBERSHIP_ENDPOINTS,
  ROLE_GROUPS,
  STANDARD_DEPARTMENTS,
  STORAGE_PATHS,
} from "@/lib/constants";
import { mutatePrivateJson, readPrivateJson } from "@/lib/portal-storage";

export interface RegistrationDeptRow {
  department: string;
  year1: number;
  year2: number;
  year3: number;
  year4: number;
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
  students: RawStudentMembership[];
  error?: string;
}

export interface AthenaEventRegRow {
  id: string;
  eventName: string;
  count: number;
  updatedBy?: string;
  updatedAt?: string;
}

/** Normalizes raw branch strings from the membership backend into standard department labels. */
function normalizeBranch(raw: unknown): string {
  const s = String(raw ?? "").trim();
  const key = s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!key) return "Other";
  return BRANCH_ALIASES[key] ?? s;
}

/** Maps raw year labels (e.g. "1st Year", "S3") to a table column key. */
function normalizeYearKey(raw: unknown): "year1" | "year2" | "year3" | "year4" | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/^(1|1st|first|s1|s2)\b/.test(s) || s.includes("1st") || s.includes("first")) return "year1";
  if (/^(2|2nd|second|s3|s4)\b/.test(s) || s.includes("2nd") || s.includes("second")) return "year2";
  if (/^(3|3rd|third|s5|s6)\b/.test(s) || s.includes("3rd") || s.includes("third")) return "year3";
  if (/^(4|4th|fourth|s7|s8)\b/.test(s) || s.includes("4th") || s.includes("fourth")) return "year4";
  return null;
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

/** Parses plain-text or JSON responses from /api/getcount into a non-negative integer. */
function parseCountResponse(rawText: string, fallbackCount: number): number {
  const trimmed = rawText.trim();
  const direct = Number(trimmed);
  if (Number.isFinite(direct) && direct >= 0) return Math.floor(direct);
  try {
    const parsed = JSON.parse(trimmed) as { count?: unknown; total?: unknown };
    const candidate = Number(parsed?.count ?? parsed?.total);
    if (Number.isFinite(candidate) && candidate >= 0) return Math.floor(candidate);
  } catch {
    // Fallback to members array length when count endpoint returns non-JSON text.
  }
  return fallbackCount;
}

/** Creates an empty department summary table with zeroed year counts. */
function buildEmptyRows(): RegistrationDeptRow[] {
  return STANDARD_DEPARTMENTS.map((department) => ({
    department,
    year1: 0,
    year2: 0,
    year3: 0,
    year4: 0,
  }));
}

/** Fetches live membership total count, table summary, and minimal student list from the backend. */
export async function fetchLiveMembershipData(): Promise<LiveMembershipData> {
  await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });

  const baseUrl = (process.env.MEMBERSHIP_API_URL || MEMBERSHIP_API_BASE).replace(/\/+$/, "");
  const now = new Date();

  try {
    const [countRes, membersRes] = await Promise.all([
      fetch(`${baseUrl}${MEMBERSHIP_ENDPOINTS.count}`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }),
      fetch(`${baseUrl}${MEMBERSHIP_ENDPOINTS.members}`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }),
    ]);

    if (!membersRes.ok) {
      throw new Error(`Membership API returned HTTP ${membersRes.status}.`);
    }

    const rawMembers = (await membersRes.json()) as Array<{
      _id?: unknown;
      name?: unknown;
      branch?: unknown;
      year?: unknown;
      createdAt?: unknown;
    }>;

    if (!Array.isArray(rawMembers)) {
      throw new Error("Unexpected response format from membership backend.");
    }

    const countText = countRes.ok ? await countRes.text() : "";
    const totalCount = parseCountResponse(countText, rawMembers.length);

    const rowMap = new Map<string, RegistrationDeptRow>(
      buildEmptyRows().map((row) => [row.department, row]),
    );

    // Strip all personal/payment fields; retain only name, branch, year, and date taken.
    const students: RawStudentMembership[] = rawMembers
      .map((m, idx) => {
        const dept = normalizeBranch(m.branch);
        const yr = normalizeYearKey(m.year);
        if (!rowMap.has(dept)) {
          rowMap.set(dept, { department: dept, year1: 0, year2: 0, year3: 0, year4: 0 });
        }
        if (yr) {
          rowMap.get(dept)![yr] += 1;
        }

        const student: RawStudentMembership = {
          id: String(m._id ?? idx),
          name: String(m.name ?? "Unknown").trim(),
          branch: String(m.branch ?? "—").trim(),
          year: String(m.year ?? "—").trim(),
          dateTaken: m.createdAt ? formatDDMMYYYY(String(m.createdAt)) : "—",
        };
        return {
          sortTime: m.createdAt ? new Date(String(m.createdAt)).getTime() : 0,
          student,
        };
      })
      .sort((a, b) => b.sortTime - a.sortTime)
      .map((entry) => entry.student);

    return {
      totalCount,
      reportDate: formatDDMMYYYY(now),
      updatedAtIso: now.toISOString(),
      rows: Array.from(rowMap.values()),
      students,
    };
  } catch (err) {
    return {
      totalCount: 0,
      reportDate: formatDDMMYYYY(now),
      updatedAtIso: now.toISOString(),
      rows: buildEmptyRows(),
      students: [],
      error: err instanceof Error ? err.message : "Failed to fetch live membership data.",
    };
  }
}

/** Lists Athena event registration counts from private storage. */
export async function fetchAthenaEventRegs(): Promise<AthenaEventRegRow[]> {
  await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const parsed = await readPrivateJson<AthenaEventRegRow[]>(STORAGE_PATHS.athenaRegs, []);
  return Array.isArray(parsed) ? parsed : [];
}

/** Adds a new Athena event entry for tracking registrations. */
export async function addAthenaRegEvent(eventName: string): Promise<AthenaEventRegRow> {
  const profile = await requireRole(ROLE_GROUPS.REG_ADMIN, { redirectOnFail: false });
  const cleanName = eventName.trim();
  if (!cleanName) throw new Error("Event name is required.");

  const row: AthenaEventRegRow = {
    id: crypto.randomUUID(),
    eventName: cleanName,
    count: 0,
    updatedBy: profile.username,
    updatedAt: new Date().toISOString(),
  };

  return mutatePrivateJson<AthenaEventRegRow[], AthenaEventRegRow>(
    STORAGE_PATHS.athenaRegs,
    [],
    (current) => ({
      next: [...(Array.isArray(current) ? current : []), row],
      result: row,
    }),
  );
}

/** Updates the registration count for a specific Athena event. */
export async function updateAthenaRegCount(
  id: string,
  count: number,
): Promise<AthenaEventRegRow> {
  const profile = await requireRole(ROLE_GROUPS.REG, { redirectOnFail: false });
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));

  return mutatePrivateJson<AthenaEventRegRow[], AthenaEventRegRow>(
    STORAGE_PATHS.athenaRegs,
    [],
    (current) => {
      const list = Array.isArray(current) ? [...current] : [];
      const idx = list.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error("Event not found.");
      const updated: AthenaEventRegRow = {
        ...list[idx],
        count: safeCount,
        updatedBy: profile.username,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return { next: list, result: updated };
    },
  );
}

/** Deletes an Athena event registration tracker entry. */
export async function deleteAthenaRegEvent(id: string): Promise<void> {
  await requireRole(ROLE_GROUPS.REG_ADMIN, { redirectOnFail: false });
  await mutatePrivateJson<AthenaEventRegRow[], void>(
    STORAGE_PATHS.athenaRegs,
    [],
    (current) => ({
      next: (Array.isArray(current) ? current : []).filter((r) => r.id !== id),
      result: undefined,
    }),
  );
}
