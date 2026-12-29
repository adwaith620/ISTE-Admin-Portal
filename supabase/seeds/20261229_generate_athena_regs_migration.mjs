/**
 * Read-only generator converting an exported portal-data/athena_registrations.json
 * snapshot into an idempotent PostgreSQL seed file (ISTE-005).
 *
 * Usage:
 *   node supabase/seeds/20261229_generate_athena_regs_migration.mjs \
 *     --in backups/athena_registrations.json \
 *     --out supabase/seeds/202612290004_migrate_athena_regs_json.sql
 */
import fs from "node:fs";
import path from "node:path";

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function sqlStr(val) {
  if (val === null || val === undefined) return "null";
  return `'${String(val).replace(/'/g, "''")}'`;
}

const inPath = path.resolve(arg("--in", "backups/athena_registrations.json"));
const outPath = path.resolve(arg("--out", "supabase/seeds/202612290004_migrate_athena_regs_json.sql"));

if (!fs.existsSync(inPath)) {
  console.error(`Input JSON not found: ${inPath}. Export portal-data/athena_registrations.json first.`);
  process.exit(1);
}

const rows = JSON.parse(fs.readFileSync(inPath, "utf8"));
if (!Array.isArray(rows)) throw new Error("Expected JSON array of Athena registration entries.");

const lines = [
  "-- Generated idempotent Athena registrations data migration (ISTE-005)",
  "-- Prerequisite: apply 202612290002_athena_registrations_table.sql first.",
  "begin;",
];
for (const r of rows) {
  const name = String(r?.eventName ?? "").trim();
  const count = Math.max(0, Math.floor(Number(r?.count) || 0));
  if (!name) continue;
  const updatedByName = r?.updatedBy ? String(r.updatedBy).trim() : null;
  const updatedAt = r?.updatedAt && !Number.isNaN(Date.parse(r.updatedAt)) ? r.updatedAt : null;
  lines.push(
    `insert into public.athena_event_registrations (event_name, count, updated_by_name${updatedAt ? ", updated_at" : ""})`,
    `values (${sqlStr(name)}, ${count}, ${sqlStr(updatedByName)}${updatedAt ? `, ${sqlStr(updatedAt)}::timestamptz` : ""})`,
    `on conflict ((lower(btrim(event_name)))) do nothing;`,
  );
}
lines.push("commit;", "");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, lines.join("\n"));
console.log(`Generated ${outPath} with ${rows.length} entries.`);
