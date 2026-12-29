/**
 * Isolated PostgreSQL verification harness using @electric-sql/pglite (WASM PG).
 * Loads from scratch dir so ZERO dependencies are added to package.json!
 *
 * Usage:
 *   node supabase/tests/test_migration_pglite.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const pgliteEntry =
  process.env.PGLITE_PATH ||
  "C:\\Users\\adwai\\.gemini\\antigravity\\brain\\d4f3004c-11ac-4f55-833a-ccb8964b1c7e\\scratch\\pg-test\\node_modules\\@electric-sql\\pglite";
const { PGlite } = await import(`file:///${pgliteEntry.replace(/\\/g, "/")}/dist/index.js`);

const repoRoot = path.resolve(process.cwd());
const schemaSql = fs.readFileSync(path.join(repoRoot, "supabase/schema.sql"), "utf8");
const migrationSql = fs.readFileSync(
  path.join(repoRoot, "supabase/migrations/202612290001_public_website_fields.sql"),
  "utf8",
);
const rollbackSql = fs.readFileSync(
  path.join(repoRoot, "supabase/rollbacks/202612290001_public_website_fields_rollback.sql"),
  "utf8",
);
const syncSql = fs.readFileSync(
  path.join(repoRoot, "supabase/seeds/202612290003_sync_2026_27_content.sql"),
  "utf8",
);

// Load baseline live-like replica fromiste-tkmce-site (titles & counts only, no phone numbers)
const siteDir = "C:\\Users\\adwai\\Documents\\ISTE\\iste-tkmce-site";
function loadArray(rel) {
  let code = fs.readFileSync(path.join(siteDir, rel), "utf8").replace(/export\s+default\s+[\s\S]*$/m, "");
  return Function(`"use strict"; return (${code.match(/const\s+\w+\s*=\s*(\[[\s\S]*\])\s*;?\s*$/m)[1]});`)();
}
const siteOngoing = loadArray("src/content/onevent.js");
const siteLatest = loadArray("src/content/latestevent.js");
const sitePast = loadArray("src/content/pastEvents.js");

const db = new PGlite();

// 1. Minimal Supabase role/auth/storage stubs
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;

  create schema if not exists auth;
  create table if not exists auth.users (
    id uuid primary key,
    email text unique
  );
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;

  create schema if not exists storage;
  create table if not exists storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false
  );
  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null,
    name text not null
  );
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
    select string_to_array(name, '/');
  $$;

  grant usage on schema public, auth, storage to anon, authenticated;
  grant select on storage.objects to anon, authenticated;
`);

// Patch pgcrypto (PGlite uses built-in gen_random_uuid() without needing pgcrypto extension file)
const schemaForPglite = schemaSql.replace(/create extension if not exists "pgcrypto";/i, "-- pgcrypto skipped (gen_random_uuid built-in in PG 17)");
await db.exec(schemaForPglite);

// Re-apply explicit grants Supabase grants by default on anon/authenticated
await db.exec(`
  grant select on public.events, public.execom_members, public.membership_qrs to anon, authenticated;
  grant select, insert, update, delete on public.profiles, public.events, public.execom_members, public.membership_qrs, public.event_deadlines to authenticated;
`);

// 2. Seed realistic baseline replica matching live Supabase counts (4 profiles, 40 events, 57 execom, 5 QRs, 2 deadlines)
const adminId = "00000000-0000-4000-8000-000000000001";
const prId = "00000000-0000-4000-8000-000000000002";
const techId = "00000000-0000-4000-8000-000000000003";
const finId = "00000000-0000-4000-8000-000000000004";

await db.exec(`
  insert into auth.users (id, email) values
    ('${adminId}', 'admin@example.test'),
    ('${prId}', 'pr@example.test'),
    ('${techId}', 'tech@example.test'),
    ('${finId}', 'finance@example.test');
  insert into public.profiles (id, username, email, role) values
    ('${adminId}', 'admin_test', 'admin@example.test', 'admin'),
    ('${prId}', 'pr_test', 'pr@example.test', 'pr'),
    ('${techId}', 'tech_test', 'tech@example.test', 'tech'),
    ('${finId}', 'fin_test', 'finance@example.test', 'finance');
  insert into public.event_deadlines (event_title, team, task_title, due_date) values
    ('Test Event', 'Tech', 'Internal Tech Task', '2026-12-31'),
    ('Test Event', 'Finance', 'Internal Finance Task', '2026-12-31');
  insert into public.membership_qrs (amount, image_url, image_path) values
    (300, 'https://example.supabase.co/storage/v1/object/public/event-posters/qr/300.jpg', 'qr/300.jpg'),
    (400, 'https://example.supabase.co/storage/v1/object/public/event-posters/qr/400.jpg', 'qr/400.jpg'),
    (500, 'https://example.supabase.co/storage/v1/object/public/event-posters/qr/500.jpg', 'qr/500.jpg'),
    (600, 'https://example.supabase.co/storage/v1/object/public/event-posters/qr/600.jpg', 'qr/600.jpg'),
    (700, 'https://example.supabase.co/storage/v1/object/public/event-posters/qr/700.jpg', 'qr/700.jpg');
  insert into storage.objects (bucket_id, name) values
    ('event-posters', 'iste/test.webp'),
    ('portal-data', 'athena_registrations.json');
`);

// Seed 40 events (5 iste:ongoing, 17 iste:past, 2 athena:latest, 16 athena:ongoing)
for (const e of siteOngoing) {
  await db.query(
    `insert into public.events (site, status, title, description, registration_open) values ($1,$2,$3,$4,false)`,
    ["iste", "ongoing", e.title, e.description],
  );
}
for (const e of sitePast) {
  await db.query(
    `insert into public.events (site, status, title, description, registration_open) values ($1,$2,$3,$4,false)`,
    ["iste", "past", e.title, e.description],
  );
}
for (const e of siteLatest) {
  await db.query(
    `insert into public.events (site, status, title, description, registration_open) values ($1,$2,$3,$4,false)`,
    ["athena", "latest", e.title, e.description],
  );
}
for (let i = 1; i <= 16; i++) {
  await db.query(
    `insert into public.events (site, status, title, description, registration_open) values ($1,$2,$3,$4,false)`,
    ["athena", "ongoing", `Athena Event ${i}`, "Test description"],
  );
}

// Seed 57 legacy 2025-26 execom rows (28 jr, 28 sr, 1 faculty Dr. Jessin T A)
for (let i = 1; i <= 28; i++) {
  await db.query(
    `insert into public.execom_members (name, position, seniority, image_url, image_path) values ($1,$2,'junior',$3,$4)`,
    [`LEGACY JUNIOR ${i}`, "EXECOM MEMBERS", `https://example.supabase.co/storage/v1/object/public/event-posters/execom/old-jr-${i}.webp`, `execom/old-jr-${i}.webp`],
  );
}
for (let i = 1; i <= 28; i++) {
  await db.query(
    `insert into public.execom_members (name, position, seniority, image_url, image_path) values ($1,$2,'senior',$3,$4)`,
    [`LEGACY SENIOR ${i}`, "DESIGN HEAD", `https://example.supabase.co/storage/v1/object/public/event-posters/execom/old-sr-${i}.webp`, `execom/old-sr-${i}.webp`],
  );
}
await db.query(
  `insert into public.execom_members (name, position, seniority, image_url, image_path) values ($1,$2,'faculty',$3,$4)`,
  ["Dr. Jessin T A", "Faculty Coordinator", "https://example.supabase.co/storage/v1/object/public/event-posters/execom/faculty-jessin.webp", "execom/faculty-jessin.webp"],
);

// Helper to count
async function count(sql) {
  return Number((await db.query(sql)).rows[0].c);
}

// Baseline counts
assert.equal(await count("select count(*) c from public.events"), 40);
assert.equal(await count("select count(*) c from public.execom_members"), 57);
console.log("PASS 1: Baseline replica loaded (events=40, execom=57, qrs=5, profiles=4, deadlines=2)");

// 3. Apply migration TWICE (idempotency test)
await db.exec(migrationSql);
await db.exec(migrationSql);
assert.equal(await count("select count(*) c from public.execom_members where academic_year='2025-26' and is_active=true"), 57);
console.log("PASS 2: Migration applied twice idempotently (pre-seed 57 rows tagged 2025-26 & remain active)");

// 4. Apply sync seed TWICE (idempotency test)
await db.exec(syncSql);
await db.exec(syncSql);

const totalExecomAfter = await count("select count(*) c from public.execom_members");
const activeExecomAfter = await count("select count(*) c from public.execom_members where is_active=true");
const archivedExecomAfter = await count("select count(*) c from public.execom_members where is_active=false");
const sluggedEvents = await count("select count(*) c from public.events where slug is not null");
const showOnIsteCount = await count("select count(*) c from public.events where show_on_iste=true");
const regOpenCount = await count("select count(*) c from public.events where registration_open=true");
const coordsPopulated = await count("select count(*) c from public.events where jsonb_array_length(program_coordinators) > 0");

assert.equal(totalExecomAfter, 118, "Expected 57 archived + 61 active = 118");
assert.equal(activeExecomAfter, 61, "Expected 61 active 2026-27 execom rows");
assert.equal(archivedExecomAfter, 57, "Expected 57 archived 2025-26 execom rows");
assert.equal(sluggedEvents, 24, "Expected all 24 ISTE website events matched & slugged");
assert.equal(showOnIsteCount, 2, "Expected exactly 2 cross-site Athena events (Noctyra, LiguéX)");
assert.equal(regOpenCount, 0, "Expected registration_open untouched (0 true)");
assert.equal(coordsPopulated, 0, "Expected zero coordinator phone numbers populated");

// Verify Dr. Jessin T A reused existing faculty photo asset URL/path
const facRows = (await db.query("select academic_year, is_active, image_path from public.execom_members where seniority='faculty' order by academic_year")).rows;
assert.equal(facRows.length, 2);
assert.equal(facRows[0].image_path, facRows[1].image_path, "Faculty photo must be reused without duplication");
console.log(`PASS 3: Sync seed applied twice idempotently (execom: 57 archived + 61 active = 118; events: 24 slugged, 2 show_on_iste, 0 reg_open, 0 phone coords; faculty photo reused)`);

// 5. Constraint tests (must reject invalid data)
async function expectFail(label, sql) {
  let failed = false;
  try {
    await db.exec(sql);
  } catch {
    failed = true;
  }
  assert.equal(failed, true, `Expected failure for: ${label}`);
}

await expectFail("invalid slug format", "insert into public.events (site,status,title,slug) values ('iste','past','Bad','Bad Slug!')");
await expectFail("negative display_order on events", "insert into public.events (site,status,title,display_order) values ('iste','past','Bad',-1)");
await expectFail("duplicate slug on same site", "insert into public.events (site,status,title,slug) values ('iste','past','Dup','blender-26')");
await expectFail("bad academic_year format", "insert into public.execom_members (name,position,seniority,image_url,academic_year) values ('X','Y','junior','https://x','2026')");
await expectFail("inconsistent active + archived_at", "insert into public.execom_members (name,position,seniority,image_url,academic_year,is_active,archived_at) values ('X','Y','junior','https://x','2026-27',true,now())");
await expectFail("duplicate execom in same year/seniority", "insert into public.execom_members (name,position,seniority,image_url,academic_year,is_active) values ('  chandana   s v ','PROGRAM COORDINATOR','junior','https://x','2026-27',true)");
console.log("PASS 4: All 6 negative constraint/uniqueness checks rejected bad data");

// Add 1 unpublished event for RLS verification
await db.query("insert into public.events (site, status, title, slug, is_published) values ('iste','upcoming','Secret Draft','secret-draft',false)");

// 6. RLS & View column tests
async function asRole(role, userId, fn) {
  await db.exec(`reset role; set request.jwt.claim.sub = '${userId || ""}'; set role ${role};`);
  try {
    await fn();
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub;");
  }
}

await asRole("anon", "", async () => {
  assert.equal(await count("select count(*) c from public.events"), 40, "anon must NOT see unpublished event");
  assert.equal(await count("select count(*) c from public.public_events"), 40);
  assert.equal(await count("select count(*) c from public.execom_members"), 61, "anon must see ONLY active 2026-27 execom");
  assert.equal(await count("select count(*) c from public.public_execom_members"), 61);
  assert.equal(await count("select count(*) c from public.public_membership_qrs"), 5);
  assert.equal(await count("select count(*) c from storage.objects"), 1, "anon must NOT see portal-data");
  await expectFail("anon read profiles", "select * from public.profiles");
  await expectFail("anon read deadlines", "select * from public.event_deadlines");
  await expectFail("anon insert event", "insert into public.events (site,status,title) values ('iste','past','Hack')");
  await expectFail("anon update qr", "update public.membership_qrs set image_url='https://evil' where amount=300");
  await expectFail("anon delete execom", "delete from public.execom_members");
});

// Verify views exclude internal columns (updated_by, *_path)
const viewCols = (await db.query(`
  select table_name, column_name from information_schema.columns
  where table_schema='public' and table_name in ('public_events','public_execom_members','public_membership_qrs')
`)).rows;
for (const forbidden of ["updated_by", "poster_path", "image_path", "created_at"]) {
  assert.equal(viewCols.some((r) => r.column_name === forbidden), false, `View must not expose ${forbidden}`);
}

await asRole("authenticated", prId, async () => {
  assert.equal(await count("select count(*) c from public.events"), 41, "PR sees unpublished draft");
  assert.equal(await count("select count(*) c from public.execom_members"), 61, "PR does NOT see archived execom");
  assert.equal(await count("select count(*) c from public.profiles"), 1, "PR sees own profile only");
  assert.equal(await count("select count(*) c from public.event_deadlines"), 0, "PR sees zero Tech/Finance deadlines");
});

await asRole("authenticated", techId, async () => {
  assert.equal(await count("select count(*) c from public.execom_members"), 118, "Tech sees active + archived execom");
  assert.equal(await count("select count(*) c from public.event_deadlines"), 1, "Tech sees Tech deadline only");
});

await asRole("authenticated", adminId, async () => {
  assert.equal(await count("select count(*) c from public.events"), 41);
  assert.equal(await count("select count(*) c from public.execom_members"), 118);
  assert.equal(await count("select count(*) c from public.profiles"), 4);
  assert.equal(await count("select count(*) c from public.event_deadlines"), 2);
});
console.log("PASS 5: All RLS, storage isolation, and restricted view projection checks PASSED");

// 7. Rollback test (zero row loss)
await db.exec(rollbackSql);
assert.equal(await count("select count(*) c from public.events"), 41);
assert.equal(await count("select count(*) c from public.execom_members"), 118);
assert.equal(await count("select count(*) c from information_schema.views where table_schema='public' and table_name like 'public_%'"), 0);
console.log("PASS 6: Rollback SQL executed cleanly with zero row loss (events=41, execom=118, 0 public_* views)");

console.log("\nALL ISOLATED POSTGRESQL (PGLITE) CHECKS PASSED.");
await db.close();
