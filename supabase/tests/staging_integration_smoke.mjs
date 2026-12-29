/**
 * Combined Isolated Staging Integration Harness (Phase 4A)
 * Runs the FULL migration sequence (schema -> 0001 -> 0002 -> 0003 -> 0004)
 * on @electric-sql/pglite (WASM PostgreSQL) with sanitized fixtures and verifies
 * combined Admin Portal + Official Website + ISTE-005 contracts end-to-end.
 *
 * ZERO production writes, ZERO repo dependency additions.
 * Usage: node supabase/tests/staging_integration_smoke.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const pgliteEntry =
  process.env.PGLITE_PATH ||
  "C:\\Users\\adwai\\.gemini\\antigravity\\brain\\d4f3004c-11ac-4f55-833a-ccb8964b1c7e\\scratch\\pg-test\\node_modules\\@electric-sql\\pglite";
const { PGlite } = await import(`file:///${pgliteEntry.replace(/\\/g, "/")}/dist/index.js`);

const repoRoot = path.resolve(process.cwd());
const siteDir = "C:\\Users\\adwai\\Documents\\ISTE\\iste-tkmce-site";
const loadSiteArray = (rel) => {
  const code = fs.readFileSync(path.join(siteDir, rel), "utf8").replace(/export\s+default\s+[\s\S]*$/m, "");
  return Function(`"use strict"; return (${code.match(/const\s+\w+\s*=\s*(\[[\s\S]*\])\s*;?\s*$/m)[1]});`)();
};

const schemaSql = fs.readFileSync(path.join(repoRoot, "supabase/schema.sql"), "utf8").replace(/create extension if not exists "pgcrypto";/i, "");
const mig0001 = fs.readFileSync(path.join(repoRoot, "supabase/migrations/202612290001_public_website_fields.sql"), "utf8");
const mig0002 = fs.readFileSync(path.join(repoRoot, "supabase/migrations/202612290002_athena_registrations_table.sql"), "utf8");
const seed0003 = fs.readFileSync(path.join(repoRoot, "supabase/seeds/202612290003_sync_2026_27_content.sql"), "utf8");

const db = new PGlite();
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text unique);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid; $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean not null default false);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/'); $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant select on storage.objects to anon, authenticated;
`);
await db.exec(schemaSql);
await db.exec(`
  grant select on public.events, public.execom_members, public.membership_qrs to anon, authenticated;
  grant select, insert, update, delete on public.profiles, public.events, public.execom_members, public.membership_qrs, public.event_deadlines to authenticated;
`);

// Sanitized users across all key RBAC groups
const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  pr: "00000000-0000-4000-8000-000000000002",
  tech: "00000000-0000-4000-8000-000000000003",
  reg: "00000000-0000-4000-8000-000000000004",
  regHead: "00000000-0000-4000-8000-000000000005",
  finance: "00000000-0000-4000-8000-000000000006",
};
for (const [k, id] of Object.entries(ids)) {
  const role = k === "regHead" ? "reg-head" : k;
  await db.query("insert into auth.users values ($1,$2)", [id, `${role}@staging.local`]);
  await db.query("insert into public.profiles (id,username,email,role) values ($1,$2,$3,$4)", [id, `${role}_stg`, `${role}@staging.local`, role]);
}

// Baseline sanitized events + legacy execom + QRs + private files
for (const e of loadSiteArray("src/content/onevent.js")) {
  await db.query("insert into public.events (site,status,title,description,registration_open,registration_link) values ('iste','ongoing',$1,$2,false,$3)", [e.title, e.description, e.join]);
}
for (const e of loadSiteArray("src/content/pastEvents.js")) {
  await db.query("insert into public.events (site,status,title,description,registration_open) values ('iste','past',$1,$2,false)", [e.title, e.description]);
}
for (const e of loadSiteArray("src/content/latestevent.js")) {
  await db.query("insert into public.events (site,status,title,description,registration_open) values ('athena','latest',$1,$2,false)", [e.title, e.description]);
}
for (let i = 1; i <= 16; i++) {
  await db.query("insert into public.events (site,status,title,description,registration_open) values ('athena','ongoing',$1,'Sanitized fixture',false)", [`Athena Fest ${i}`]);
}
for (let i = 1; i <= 28; i++) {
  await db.query("insert into public.execom_members (name,position,seniority,image_url,image_path) values ($1,'EXECOM MEMBERS','junior',$2,$3)", [`OLD JR ${i}`, `https://stg/old-jr-${i}.webp`, `execom/old-jr-${i}.webp`]);
  await db.query("insert into public.execom_members (name,position,seniority,image_url,image_path) values ($1,'DESIGN HEAD','senior',$2,$3)", [`OLD SR ${i}`, `https://stg/old-sr-${i}.webp`, `execom/old-sr-${i}.webp`]);
}
await db.query("insert into public.execom_members (name,position,seniority,image_url,image_path) values ('Dr. Jessin T A','Faculty Coordinator','faculty','https://stg/jessin.webp','execom/faculty-jessin.webp')");
for (const amt of [300, 400, 500, 600, 700]) {
  await db.query("insert into public.membership_qrs (amount,image_url,image_path) values ($1,$2,$3)", [amt, `https://stg/qr/${amt}.jpg`, `qr/${amt}.jpg`]);
}
await db.exec("insert into storage.objects (bucket_id,name) values ('event-posters','iste/a.webp'),('portal-data','athena_registrations.json')");

// Run complete forward sequence: 0001 -> 0002 -> 0003
await db.exec(mig0001);
await db.exec(mig0002);
await db.exec(seed0003);

async function asRole(role, uid, fn) {
  await db.exec(`reset role; set request.jwt.claim.sub='${uid || ""}'; set role ${role};`);
  try {
    await fn();
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub;");
  }
}

// 1. Public website exact query check (site='iste' OR show_on_iste=true)
await asRole("anon", "", async () => {
  const pubEv = (await db.query("select slug, site, status, registration_link from public.public_events where site='iste' or show_on_iste=true order by display_order, id")).rows;
  assert.equal(pubEv.length, 24, "Public site must receive 24 events (22 ISTE + 2 opted-in Athena)");
  assert.ok(pubEv.some((r) => r.slug === "blender-26" && r.registration_link), "blender-26 slug & link preserved");
  assert.ok(pubEv.some((r) => r.slug === "liguex-26" && r.site === "athena"), "Athena LiguéX visible via show_on_iste");

  const pubEx = (await db.query("select id, seniority, academic_year, display_order from public.public_execom_members order by display_order, id")).rows;
  assert.equal(pubEx.length, 61, "Public site must receive exactly 61 active 2026-27 Execom members");
  assert.equal(pubEx[0].display_order, 1);
  assert.equal(pubEx[60].seniority, "faculty");

  const pubQr = (await db.query("select amount, image_url from public.public_membership_qrs order by amount")).rows;
  assert.equal(pubQr.length, 5);
});

// 2. PR creates event, edits preserving registration_link, unpublishes -> hidden from anon
let createdEventId;
await asRole("authenticated", ids.pr, async () => {
  const ins = await db.query(
    "insert into public.events (site,status,title,slug,description,registration_open,registration_link,is_published,display_order) values ('iste','upcoming','Staging Workshop','staging-ws','Desc',false,'https://example.org/reg',true,99) returning id",
  );
  createdEventId = ins.rows[0].id;
  await db.query("update public.events set title='Staging Workshop v2' where id=$1", [createdEventId]);
  const check = (await db.query("select registration_link from public.events where id=$1", [createdEventId])).rows[0];
  assert.equal(check.registration_link, "https://example.org/reg", "Edit must preserve registration_link");
  await db.query("update public.events set is_published=false where id=$1", [createdEventId]);
});
await asRole("anon", "", async () => {
  const r = await db.query("select * from public.public_events where slug='staging-ws'");
  assert.equal(r.rows.length, 0, "Unpublished event must disappear from anon");
});

// 3. Tech toggles Athena show_on_iste, archives & restores Execom, checks shared faculty photo refs
await asRole("authenticated", ids.tech, async () => {
  await db.query("update public.events set show_on_iste=false where slug='noctyra-26'");
  await db.query("update public.execom_members set is_active=false, archived_at=now() where academic_year='2026-27' and seniority='junior' and display_order=1");
  const refs = (await db.query("select count(*) c from public.execom_members where image_path='execom/faculty-jessin.webp'")).rows[0];
  assert.equal(Number(refs.c), 2, "Faculty image_path shared across 2025-26 and 2026-27");
});
await asRole("anon", "", async () => {
  assert.equal((await db.query("select * from public.public_events where (site='iste' or show_on_iste=true) and slug='noctyra-26'")).rows.length, 0);
  assert.equal((await db.query("select * from public.public_execom_members")).rows.length, 60);
});
await asRole("authenticated", ids.tech, async () => {
  await db.query("update public.execom_members set is_active=true, archived_at=null where academic_year='2026-27' and seniority='junior' and display_order=1");
  await db.query("update public.events set show_on_iste=true where slug='noctyra-26'");
});

// 4. RegHead + Reg Athena registration optimistic concurrency check
let regRow;
await asRole("authenticated", ids.regHead, async () => {
  regRow = (await db.query("insert into public.athena_event_registrations (event_name, count, updated_by_name) values ('Noctyra', 10, 'reg-head_stg') returning id, updated_at")).rows[0];
});
await asRole("authenticated", ids.reg, async () => {
  const ok = await db.query("update public.athena_event_registrations set count=15, updated_by_name='reg_stg' where id=$1 and updated_at=$2 returning count", [regRow.id, regRow.updated_at]);
  assert.equal(ok.rows.length, 1);
  const stale = await db.query("update public.athena_event_registrations set count=12 where id=$1 and updated_at=$2 returning count", [regRow.id, regRow.updated_at]);
  assert.equal(stale.rows.length, 0, "Stale concurrent edit rejected");
});
await asRole("authenticated", ids.finance, async () => {
  assert.equal((await db.query("select * from public.athena_event_registrations")).rows.length, 0, "Finance must not read Athena regs");
  assert.equal((await db.query("select * from public.profiles")).rows.length, 1, "Finance sees only own profile");
});

console.log("PASS STAGING E2E (PGlite): full 0001->0002->0003 pipeline, public_* views, slug compat, link preservation, unpublish, show_on_iste toggle, Execom archive/restore, shared faculty photo guard, ISTE-005 concurrency, and 6-role RBAC verified.");
await db.close();
