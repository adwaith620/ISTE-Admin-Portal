/**
 * Phase 3B Idempotent SQL Generator (READ-ONLY — never writes to Supabase!).
 *
 * Reads the official tkmceiste/iste-tkmce-site content files and produces a
 * reviewable, transactional, idempotent SQL seed file covering:
 *   1. Archival of pre-existing 2025-26 execom_members rows (NEVER deletes!).
 *   2. Upsert of all 61 2026-27 execom_members rows with display_order 1..61.
 *      - Dr. Jessin T A (faculty) reuses his existing Storage image_url/path.
 *      - Placeholder URL tokens (<STORAGE_BASE>/execom/2026-27-XX.webp) are
 *        emitted for members whose new compressed portraits must be uploaded first
 *        during the approved Phase 3B apply step.
 *   3. Reconciliation updates for all 24 ISTE website events (22 site='iste' +
 *      2 cross-site Athena events: Noctyra, LiguéX via show_on_iste = true).
 *      - Does NOT invent missing venues or dates.
 *      - Does NOT populate coordinator phone numbers (awaits explicit consent).
 *      - Does NOT automatically set registration_open = true from banner visibility.
 *      - Corrects GitHub guideline filename: github-guidelines.jpeg -> github-guideline.jpeg.
 *
 * Usage:
 *   node supabase/seeds/20261229_generate_sync_sql.mjs \
 *     --site-dir "C:\Users\adwai\Documents\ISTE\iste-tkmce-site" \
 *     --out "supabase/seeds/202612290002_sync_2026_27_content.sql"
 */
import fs from "node:fs";
import path from "node:path";

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const siteDir = path.resolve(arg("--site-dir", "C:\\Users\\adwai\\Documents\\ISTE\\iste-tkmce-site"));
const outSql = path.resolve(
  arg("--out", "supabase/seeds/202612290003_sync_2026_27_content.sql"),
);
const storagePlaceholder = arg("--storage-base", "https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters");

function loadExportArray(relPath) {
  let code = fs.readFileSync(path.join(siteDir, relPath), "utf8");
  code = code.replace(/export\s+default\s+[\s\S]*$/m, "");
  const m = code.match(/const\s+\w+\s*=\s*(\[[\s\S]*\])\s*;?\s*$/m);
  if (!m) throw new Error(`Unable to parse array from ${relPath}`);
  return Function(`"use strict"; return (${m[1]});`)();
}

function sqlStr(val) {
  if (val === null || val === undefined) return "null";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function slugify(title) {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function fixGuidelinePath(rel) {
  if (!rel) return null;
  if (rel === "/event/github/github-guidelines.jpeg") {
    const fixed = "/event/github/github-guideline.jpeg";
    const diskOk = fs.existsSync(path.join(siteDir, "public", fixed.replace(/^\//, "")));
    if (!diskOk) throw new Error(`Expected corrected guideline file missing on disk: ${fixed}`);
    return fixed;
  }
  return rel;
}

const execom = loadExportArray("src/content/execomMembers.js");
const ongoing = loadExportArray("src/content/onevent.js");
const latest = loadExportArray("src/content/latestevent.js");
const past = loadExportArray("src/content/pastEvents.js");

if (execom.length !== 61) {
  console.warn(`Warning: expected 61 execom members, found ${execom.length}`);
}

// Verify all local execom photo files exist
for (const m of execom) {
  const full = path.join(siteDir, "public", m.image.replace(/^\//, ""));
  if (!fs.existsSync(full)) throw new Error(`Missing local execom photo: ${full}`);
}

// Dedupe/validate slugs across events
const usedSlugs = new Set();
function resolveEventSlug(ev, site) {
  const raw = ev.id ? String(ev.id).toLowerCase() : slugify(ev.title);
  const key = `${site}:${raw}`;
  if (usedSlugs.has(key)) throw new Error(`Duplicate slug detected: ${key}`);
  usedSlugs.add(key);
  return raw;
}

const lines = [];
lines.push("-- ============================================================================");
lines.push("-- Generated Seed: 202612290002_sync_2026_27_content.sql");
lines.push("-- Status:         PREPARED FOR REVIEW — DO NOT EXECUTE WITHOUT APPROVAL");
lines.push("-- Prerequisites:  1) Backup existing tables (20261229_backup_public_tables.mjs)");
lines.push("--                 2) Apply 202612290001_public_website_fields.sql");
lines.push("--                 3) Upload 60 compressed 2026-27 portraits & 3 guideline images");
lines.push("--                    into event-posters/ (execom/2026-27-*.jpg, iste/guidelines-*)");
lines.push("--                    and replace <PROJECT_REF> placeholder URLs with actual URLs.");
lines.push("-- Safety:         * Zero DELETE statements (2025-26 Execom archived via is_active=false)");
lines.push("--                 * Idempotent (safe to re-run inside a transaction)");
lines.push("--                 * Does NOT populate coordinator phone numbers");
lines.push("--                 * Does NOT auto-enable registration_open from banner visibility");
lines.push("-- ============================================================================");
lines.push("");
lines.push("begin;");
lines.push("");
lines.push("-- ----------------------------------------------------------------------------");
lines.push("-- 1. Archive 2025-26 Execom rows (soft archive, zero deletions)");
lines.push("-- ----------------------------------------------------------------------------");
lines.push("update public.execom_members");
lines.push("set is_active = false,");
lines.push("    archived_at = coalesce(archived_at, now())");
lines.push("where academic_year = '2025-26'");
lines.push("  and is_active = true;");
lines.push("");
lines.push("-- Update column default so future Admin Portal inserts land in the active tenure");
lines.push("alter table public.execom_members");
lines.push("  alter column academic_year set default '2026-27';");
lines.push("");
lines.push("-- ----------------------------------------------------------------------------");
lines.push("-- 2. Upsert 2026-27 Execom roster (61 rows, display_order 1..61)");
lines.push("--    Faculty Coordinator (Dr. Jessin T A) reuses existing Storage asset URL/path");
lines.push("--    from his archived 2025-26 row when present (zero duplicate Storage objects).");
lines.push("-- ----------------------------------------------------------------------------");

execom.forEach((m, idx) => {
  const order = idx + 1;
  const cleanName = m.name.replace(/\s+/g, " ").trim();
  const cleanPos = m.position.replace(/\s+/g, " ").trim();
  const imagePath = `execom/2026-27-${String(m.id).padStart(2, "0")}.jpg`;
  const imageUrl = `${storagePlaceholder}/${imagePath}`;

  if (m.seniority === "faculty") {
    // Reuse existing faculty image_url/image_path from 2025-26 if available
    lines.push(`insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)`);
    lines.push(`select`);
    lines.push(`  ${sqlStr(cleanName)},`);
    lines.push(`  ${sqlStr(cleanPos)},`);
    lines.push(`  ${sqlStr(m.seniority)},`);
    lines.push(`  coalesce((select image_url from public.execom_members where academic_year = '2025-26' and seniority = 'faculty' and lower(regexp_replace(btrim(name), '\\s+', ' ', 'g')) = lower(regexp_replace(btrim(${sqlStr(cleanName)}), '\\s+', ' ', 'g')) limit 1), ${sqlStr(imageUrl)}),`);
    lines.push(`  coalesce((select image_path from public.execom_members where academic_year = '2025-26' and seniority = 'faculty' and lower(regexp_replace(btrim(name), '\\s+', ' ', 'g')) = lower(regexp_replace(btrim(${sqlStr(cleanName)}), '\\s+', ' ', 'g')) limit 1), ${sqlStr(imagePath)}),`);
    lines.push(`  '2026-27', true, ${order}, null`);
    lines.push(`on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\\s+', ' ', 'g'))))`);
    lines.push(`do update set position = excluded.position, is_active = true, display_order = excluded.display_order, archived_at = null;`);
  } else {
    lines.push(`insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)`);
    lines.push(`values (${sqlStr(cleanName)}, ${sqlStr(cleanPos)}, ${sqlStr(m.seniority)}, ${sqlStr(imageUrl)}, ${sqlStr(imagePath)}, '2026-27', true, ${order}, null)`);
    lines.push(`on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\\s+', ' ', 'g'))))`);
    lines.push(`do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;`);
  }
});

lines.push("");
lines.push("-- ----------------------------------------------------------------------------");
lines.push("-- 3. Reconcile all 24 ISTE website events (UPDATE by site + normalized title)");
lines.push("--    * registration_open is NOT flipped true automatically from banner visibility.");
lines.push("--    * program_coordinators phone numbers are NOT populated without consent.");
lines.push("--    * venues are NOT invented (left null where absent).");
lines.push("--    * Noctyra & LiguéX live under site='athena', status='latest' and receive");
lines.push("--      show_on_iste = true so the ISTE Latest Events carousel includes them.");
lines.push("-- ----------------------------------------------------------------------------");

function emitEventUpdate(ev, opts) {
  const slug = resolveEventSlug(ev, opts.site);
  const guideline = fixGuidelinePath(ev.guidelineImage);
  const regFee = ev.regFee ?? null;
  const regDeadline = ev.regDeadline ?? null;
  const eventDate = ev.eventDate ?? null;

  lines.push(`-- [${opts.site}:${opts.status}] ${ev.title} (slug=${slug}${guideline ? `, guideline=${guideline}` : ""})`);
  lines.push(`update public.events`);
  lines.push(`set slug = ${sqlStr(slug)},`);
  lines.push(`    reg_fee = coalesce(${sqlStr(regFee)}, reg_fee),`);
  lines.push(`    reg_deadline = coalesce(${sqlStr(regDeadline)}, reg_deadline),`);
  if (eventDate) {
    lines.push(`    event_date = coalesce(event_date, ${sqlStr(eventDate)}),`);
  }
  lines.push(`    show_on_iste = ${opts.showOnIste ? "true" : "false"},`);
  lines.push(`    display_order = ${opts.order}`);
  lines.push(`where site = ${sqlStr(opts.site)}`);
  lines.push(`  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace(${sqlStr(ev.title)}, '[^a-zA-Z0-9]', '', 'g'));`);
  if (guideline) {
    lines.push(`-- TODO (Phase 3B apply): upload public${guideline} -> event-posters/iste/guideline-${slug}.jpeg and append { url, path, label: 'Guidelines' } to posters[] (preserving existing primary poster).`);
  }
  lines.push("");
}

ongoing.forEach((ev, idx) =>
  emitEventUpdate(ev, { site: "iste", status: "ongoing", showOnIste: false, order: idx + 1 }),
);
latest.forEach((ev, idx) =>
  emitEventUpdate(ev, { site: "athena", status: "latest", showOnIste: true, order: idx + 1 }),
);
past.forEach((ev, idx) =>
  emitEventUpdate(ev, { site: "iste", status: "past", showOnIste: false, order: idx + 1 }),
);

lines.push("commit;");
lines.push("");

fs.mkdirSync(path.dirname(outSql), { recursive: true });
fs.writeFileSync(outSql, lines.join("\n"));
console.log(`Generated ${outSql} (${lines.length} lines) | execom=${execom.length} | ongoing=${ongoing.length} | latest(athena)=${latest.length} | past=${past.length}`);
