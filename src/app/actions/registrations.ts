"use server";

import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export interface RegistrationDeptRow {
  department: string;
  year1: number;
  year2: number;
  year3: number;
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

const REG_STORAGE_PATH = "_portal/registrations.json";
const ATHENA_REG_STORAGE_PATH = "_portal/athena_registrations.json";

const DEFAULT_SHEET: RegistrationsSheet = {
  reportDate: "12/12/2026",
  rows: [
    { department: "CS", year1: 58, year2: 12, year3: 0 },
    { department: "CS AI", year1: 29, year2: 5, year3: 0 },
    { department: "ECE", year1: 68, year2: 26, year3: 0 },
    { department: "EEE", year1: 24, year2: 4, year3: 0 },
    { department: "ER", year1: 15, year2: 1, year3: 0 },
    { department: "Mech", year1: 78, year2: 7, year3: 2 },
    { department: "Civil", year1: 64, year2: 8, year3: 0 },
    { department: "Chemical", year1: 34, year2: 3, year3: 0 },
    { department: "Arch", year1: 0, year2: 0, year3: 0 },
  ],
};

export async function fetchRegistrationsSheet(): Promise<RegistrationsSheet> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("event-posters")
    .download(REG_STORAGE_PATH);

  if (error || !data) return DEFAULT_SHEET;
  try {
    const parsed = JSON.parse(await data.text()) as RegistrationsSheet;
    if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
      return parsed;
    }
    return DEFAULT_SHEET;
  } catch {
    return DEFAULT_SHEET;
  }
}

export async function saveRegistrationsSheet(
  sheet: RegistrationsSheet,
): Promise<RegistrationsSheet> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const admin = createAdminClient();

  const sanitized: RegistrationsSheet = {
    reportDate: sheet.reportDate.trim() || DEFAULT_SHEET.reportDate,
    rows: sheet.rows.map((r) => ({
      department: r.department.trim(),
      year1: Math.max(0, Math.floor(Number(r.year1) || 0)),
      year2: Math.max(0, Math.floor(Number(r.year2) || 0)),
      year3: Math.max(0, Math.floor(Number(r.year3) || 0)),
    })),
  };

  const blob = new Blob([JSON.stringify(sanitized)], { type: "application/json" });
  const { error } = await admin.storage
    .from("event-posters")
    .upload(REG_STORAGE_PATH, blob, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) throw new Error(error.message);
  return sanitized;
}

async function readAthenaRegs(): Promise<AthenaEventRegRow[]> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("event-posters")
    .download(ATHENA_REG_STORAGE_PATH);

  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) ? (parsed as AthenaEventRegRow[]) : [];
  } catch {
    return [];
  }
}

async function writeAthenaRegs(rows: AthenaEventRegRow[]): Promise<void> {
  const admin = createAdminClient();
  const blob = new Blob([JSON.stringify(rows)], { type: "application/json" });
  const { error } = await admin.storage
    .from("event-posters")
    .upload(ATHENA_REG_STORAGE_PATH, blob, {
      contentType: "application/json",
      upsert: true,
    });
  if (error) throw new Error(error.message);
}

export async function fetchAthenaEventRegs(): Promise<AthenaEventRegRow[]> {
  await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  return readAthenaRegs();
}

export async function addAthenaRegEvent(eventName: string): Promise<AthenaEventRegRow> {
  const profile = await requireRole(["admin", "reg-head"], { redirectOnFail: false });
  const cleanName = eventName.trim();
  if (!cleanName) throw new Error("Event name is required.");

  const existing = await readAthenaRegs();
  const row: AthenaEventRegRow = {
    id: crypto.randomUUID(),
    eventName: cleanName,
    count: 0,
    updatedBy: profile.username,
    updatedAt: new Date().toISOString(),
  };
  await writeAthenaRegs([...existing, row]);
  return row;
}

export async function updateAthenaRegCount(
  id: string,
  count: number,
): Promise<AthenaEventRegRow> {
  const profile = await requireRole(["admin", "reg", "reg-head"], { redirectOnFail: false });
  const safeCount = Math.max(0, Math.floor(Number(count) || 0));

  const existing = await readAthenaRegs();
  const idx = existing.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Event not found.");

  const updated: AthenaEventRegRow = {
    ...existing[idx],
    count: safeCount,
    updatedBy: profile.username,
    updatedAt: new Date().toISOString(),
  };
  existing[idx] = updated;
  await writeAthenaRegs(existing);
  return updated;
}

export async function deleteAthenaRegEvent(id: string): Promise<void> {
  await requireRole(["admin", "reg-head"], { redirectOnFail: false });
  const existing = await readAthenaRegs();
  await writeAthenaRegs(existing.filter((r) => r.id !== id));
}
