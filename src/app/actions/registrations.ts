"use server";

import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { mutatePrivateJson, readPrivateJson, writePrivateJson } from "@/lib/portal-storage";

const registrationsSheetSchema = z.object({
  reportDate: z.string().trim().min(1).max(32),
  rows: z
    .array(
      z.object({
        department: z.string().trim().min(1).max(60),
        year1: z.number().int().min(0).max(100_000),
        year2: z.number().int().min(0).max(100_000),
        year3: z.number().int().min(0).max(100_000),
        year4: z.number().int().min(0).max(100_000),
      }),
    )
    .min(1)
    .max(50),
});

export interface RegistrationDeptRow {
  department: string;
  year1: number;
  year2: number;
  year3: number;
  year4: number;
}

export interface RegistrationsSheet {
  reportDate: string;
  rows: RegistrationDeptRow[];
}

export interface AthenaEventRegRow {
  id: string;
  eventName: string;
  count: number;
  updatedBy?: string;
  updatedAt?: string;
}

const REG_STORAGE_PATH = "registrations.json";
const ATHENA_REG_STORAGE_PATH = "athena_registrations.json";

const STANDARD_DEPARTMENTS = [
  "CS",
  "CS AI",
  "ECE",
  "EEE",
  "ER",
  "Mech",
  "Civil",
  "Chemical",
  "Arch",
] as const;

const DEFAULT_SHEET: RegistrationsSheet = {
  reportDate: "13/12/2026",
  rows: [
    { department: "CS", year1: 58, year2: 12, year3: 0, year4: 0 },
    { department: "CS AI", year1: 29, year2: 5, year3: 0, year4: 0 },
    { department: "ECE", year1: 69, year2: 26, year3: 0, year4: 0 },
    { department: "EEE", year1: 28, year2: 4, year3: 0, year4: 0 },
    { department: "ER", year1: 16, year2: 1, year3: 0, year4: 0 },
    { department: "Mech", year1: 81, year2: 7, year3: 2, year4: 0 },
    { department: "Civil", year1: 64, year2: 8, year3: 0, year4: 0 },
    { department: "Chemical", year1: 34, year2: 4, year3: 0, year4: 0 },
    { department: "Arch", year1: 0, year2: 0, year3: 0, year4: 0 },
  ],
};

function normalizeSheet(sheet: RegistrationsSheet): RegistrationsSheet {
  return {
    reportDate: sheet.reportDate || DEFAULT_SHEET.reportDate,
    rows: sheet.rows.map((r) => ({
      department: r.department,
      year1: Number(r.year1) || 0,
      year2: Number(r.year2) || 0,
      year3: Number(r.year3) || 0,
      year4: Number(r.year4) || 0,
    })),
  };
}

function normalizeBranch(raw: unknown): string {
  const s = String(raw ?? "").trim();
  const key = s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!key) return "Other";
  if (key === "cs" || key === "cse" || key === "computer science" || key === "computer science and engineering") return "CS";
  if (key === "cs ai" || key === "cse ai" || key === "ai" || key === "csai" || key === "computer science ai") return "CS AI";
  if (key === "ece" || key === "ec" || key === "electronics and communication") return "ECE";
  if (key === "eee" || key === "ee" || key === "electrical and electronics") return "EEE";
  if (key === "er" || key === "robotics" || key === "ece r") return "ER";
  if (key === "mech" || key === "me" || key === "mechanical") return "Mech";
  if (key === "civil" || key === "ce") return "Civil";
  if (key === "chemical" || key === "che" || key === "ch") return "Chemical";
  if (key === "arch" || key === "b arch" || key === "barch" || key === "architecture") return "Arch";
  return s;
}

function normalizeYearKey(raw: unknown): "year1" | "year2" | "year3" | "year4" | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/^(1|1st|first|s1|s2)\b/.test(s) || s.includes("1st") || s.includes("first")) return "year1";
  if (/^(2|2nd|second|s3|s4)\b/.test(s) || s.includes("2nd") || s.includes("second")) return "year2";
  if (/^(3|3rd|third|s5|s6)\b/.test(s) || s.includes("3rd") || s.includes("third")) return "year3";
  if (/^(4|4th|fourth|s7|s8)\b/.test(s) || s.includes("4th") || s.includes("fourth")) return "year4";
  return null;
}

function formatTodayDDMMYYYY(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = String(now.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

export async function fetchRegistrationsSheet(): Promise<RegistrationsSheet> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const parsed = await readPrivateJson<RegistrationsSheet>(REG_STORAGE_PATH, DEFAULT_SHEET);
  if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
    return normalizeSheet(parsed);
  }
  return DEFAULT_SHEET;
}

export async function saveRegistrationsSheet(
  sheet: RegistrationsSheet,
): Promise<RegistrationsSheet> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const parsed = registrationsSheetSchema.parse(sheet);

  const sanitized: RegistrationsSheet = {
    reportDate: parsed.reportDate || DEFAULT_SHEET.reportDate,
    rows: parsed.rows.map((r) => ({
      department: r.department,
      year1: r.year1,
      year2: r.year2,
      year3: r.year3,
      year4: r.year4,
    })),
  };

  await writePrivateJson(REG_STORAGE_PATH, sanitized);
  return sanitized;
}

export async function syncIsteRegistrationsFromMembership(): Promise<{
  sheet: RegistrationsSheet;
  syncedCount: number;
}> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });

  const baseUrl = process.env.MEMBERSHIP_API_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error(
      "MEMBERSHIP_API_URL is not configured. Add it to .env.local and restart the server.",
    );
  }

  const res = await fetch(`${baseUrl}/api/getmembers`, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`Membership API returned HTTP ${res.status}.`);
  }

  const members = (await res.json()) as Array<{ branch?: unknown; year?: unknown }>;
  if (!Array.isArray(members)) {
    throw new Error("Unexpected response format from /api/getmembers.");
  }

  const rowMap = new Map<string, RegistrationDeptRow>();
  for (const dept of STANDARD_DEPARTMENTS) {
    rowMap.set(dept, { department: dept, year1: 0, year2: 0, year3: 0, year4: 0 });
  }

  for (const m of members) {
    const dept = normalizeBranch(m.branch);
    const yr = normalizeYearKey(m.year);
    if (!rowMap.has(dept)) {
      rowMap.set(dept, { department: dept, year1: 0, year2: 0, year3: 0, year4: 0 });
    }
    const row = rowMap.get(dept)!;
    if (yr) {
      row[yr] += 1;
    }
  }

  const sheet: RegistrationsSheet = {
    reportDate: formatTodayDDMMYYYY(),
    rows: Array.from(rowMap.values()),
  };

  await writePrivateJson(REG_STORAGE_PATH, sheet);
  return { sheet, syncedCount: members.length };
}

export async function fetchAthenaEventRegs(): Promise<AthenaEventRegRow[]> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const parsed = await readPrivateJson<AthenaEventRegRow[]>(ATHENA_REG_STORAGE_PATH, []);
  return Array.isArray(parsed) ? parsed : [];
}

export async function addAthenaRegEvent(eventName: string): Promise<AthenaEventRegRow> {
  const profile = await requireRole(["admin", "reg-head"], { redirectOnFail: false });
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
    ATHENA_REG_STORAGE_PATH,
    [],
    (current) => ({
      next: [...(Array.isArray(current) ? current : []), row],
      result: row,
    }),
  );
}

export async function updateAthenaRegCount(
  id: string,
  count: number,
): Promise<AthenaEventRegRow> {
  const profile = await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));

  return mutatePrivateJson<AthenaEventRegRow[], AthenaEventRegRow>(
    ATHENA_REG_STORAGE_PATH,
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

export async function deleteAthenaRegEvent(id: string): Promise<void> {
  await requireRole(["admin", "reg-head"], { redirectOnFail: false });
  await mutatePrivateJson<AthenaEventRegRow[], void>(
    ATHENA_REG_STORAGE_PATH,
    [],
    (current) => ({
      next: (Array.isArray(current) ? current : []).filter((r) => r.id !== id),
      result: undefined,
    }),
  );
}
