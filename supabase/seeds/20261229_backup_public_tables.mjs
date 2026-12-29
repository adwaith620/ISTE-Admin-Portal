/**
 * Read-only backup utility for public Supabase tables before Phase 3B migration.
 * Does NOT write to Supabase or modify any database records.
 *
 * Usage:
 *   node supabase/seeds/20261229_backup_public_tables.mjs --out <backup-dir>
 *
 * Notes:
 *   - Uses NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY from .env.local
 *     for public tables (events, execom_members, membership_qrs).
 *   - To also back up private tables (profiles, event_deadlines), run pg_dump or
 *     export CSVs from the Supabase Dashboard before applying production SQL.
 *   - Never commit generated backup files containing credentials or personal data.
 */
import fs from "node:fs";
import path from "node:path";

function loadEnv(envPath) {
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  return out;
}

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const outDir =
  outIdx >= 0 && args[outIdx + 1]
    ? path.resolve(args[outIdx + 1])
    : path.resolve(process.cwd(), "backups", new Date().toISOString().replace(/[:.]/g, "-"));

const env = { ...loadEnv(path.resolve(process.cwd(), ".env.local")), ...process.env };
const sbUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const sbKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

if (!sbUrl || !sbKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
const tables = ["events", "execom_members", "membership_qrs"];
const manifest = { createdAt: new Date().toISOString(), supabaseHost: new URL(sbUrl).host, tables: {} };

for (const table of tables) {
  const res = await fetch(`${sbUrl}/rest/v1/${table}?select=*`, { headers });
  if (!res.ok) {
    throw new Error(`Backup failed for ${table}: HTTP ${res.status}`);
  }
  const rows = await res.json();
  const filePath = path.join(outDir, `${table}.json`);
  fs.writeFileSync(filePath, JSON.stringify(rows, null, 2));
  manifest.tables[table] = { count: rows.length, file: path.basename(filePath) };
  console.log(`Backed up ${table}: ${rows.length} rows -> ${filePath}`);
}

fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`Backup manifest written to ${path.join(outDir, "manifest.json")}`);
