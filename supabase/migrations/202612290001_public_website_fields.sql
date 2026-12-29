-- ============================================================================
-- Migration: 202612290001_public_website_fields.sql
-- Purpose:   Additive, backwards-compatible schema updates preparing Supabase
--            for dynamic integration with tkmceiste/iste-tkmce-site (Vite SPA)
--            while preserving historical Execom records and tightening public
--            anonymous read access.
--
-- Status:    PREPARED FOR REVIEW — DO NOT EXECUTE ON PRODUCTION WITHOUT APPROVAL
-- Target:    Supabase project echdvzluiwtnedrtyaqf (PostgreSQL 17.x)
-- Depends:   supabase/schema.sql baseline (5 tables + 2 RPC helpers)
-- Notes:     * Purely additive (no DROP TABLE, no DELETE, no destructive ALTER).
--            * Fully idempotent (safe to re-run inside a transaction).
--            * Existing Admin Portal Server Actions continue working unchanged.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Events — public website metadata, visibility & ordering
-- ----------------------------------------------------------------------------
alter table public.events
  add column if not exists slug text,
  add column if not exists reg_fee text,
  add column if not exists reg_deadline text,
  add column if not exists is_published boolean not null default true,
  add column if not exists show_on_iste boolean not null default false,
  add column if not exists display_order integer not null default 0;

-- Slug format: lowercase ASCII letters, digits, hyphens (URL-safe for /event/:eventId)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_slug_format_check'
  ) then
    alter table public.events
      add constraint events_slug_format_check
      check (slug is null or slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');
  end if;
end $$;

-- Non-negative display ordering
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_display_order_check'
  ) then
    alter table public.events
      add constraint events_display_order_check
      check (display_order >= 0);
  end if;
end $$;

-- Unique slug per site (null allowed for legacy past events without detail route)
create unique index if not exists idx_events_site_slug_unique
  on public.events (site, slug)
  where slug is not null;

-- Covering index for public website feed queries (published events, ISTE + opted-in Athena)
create index if not exists idx_events_public_feed
  on public.events (is_published, site, status, display_order, created_at desc);

create index if not exists idx_events_show_on_iste
  on public.events (show_on_iste, status, display_order)
  where is_published = true and show_on_iste = true;

-- Guard: prevent non-admin roles from publishing/unpublishing or changing show_on_iste?
-- NOTE: Existing EVENTS role group ('admin','pr','pr-head','tech','tech-head') manages events.
-- Keep compatibility with ROLE_GROUPS.EVENTS; revisit granular publish rights in Phase 3D if desired.

-- ----------------------------------------------------------------------------
-- 2. Execom Members — tenure history, soft archival & hierarchy ordering
-- ----------------------------------------------------------------------------
alter table public.execom_members
  add column if not exists academic_year text not null default '2025-26',
  add column if not exists is_active boolean not null default true,
  add column if not exists display_order integer not null default 0,
  add column if not exists archived_at timestamptz;

-- Ensure academic_year follows 'YYYY-YY' format (e.g., '2025-26', '2026-27')
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'execom_members_academic_year_check'
  ) then
    alter table public.execom_members
      add constraint execom_members_academic_year_check
      check (academic_year ~ '^[0-9]{4}-[0-9]{2}$');
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'execom_members_display_order_check'
  ) then
    alter table public.execom_members
      add constraint execom_members_display_order_check
      check (display_order >= 0);
  end if;
end $$;

-- Consistency check: active rows must not carry an archived_at timestamp
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'execom_members_archive_consistency_check'
  ) then
    alter table public.execom_members
      add constraint execom_members_archive_consistency_check
      check ((is_active = true and archived_at is null) or is_active = false);
  end if;
end $$;

-- Idempotent deduplication key per academic year + normalized name + seniority
-- (Allows the same person to exist in 2025-26 as junior AND in 2026-27 as senior,
--  and allows faculty to carry a tenure record per year without overwriting history.)
create unique index if not exists idx_execom_tenure_identity_unique
  on public.execom_members (
    academic_year,
    seniority,
    lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))
  );

create index if not exists idx_execom_public_active
  on public.execom_members (is_active, seniority, display_order, id);

create index if not exists idx_execom_academic_year
  on public.execom_members (academic_year, is_active, display_order);

-- IMPORTANT: Default for *future* inserts (after Phase 3B backfill) should be updated
-- by the Phase 3B seed or a follow-up default change once 2026-27 is active.
-- Existing 57 live rows currently belong to the 2025-26 tenure, which is why the
-- additive column default is intentionally '2025-26' to tag pre-existing history accurately.

-- ----------------------------------------------------------------------------
-- 3. Row Level Security — tighten anon reads to intended public rows only
-- ----------------------------------------------------------------------------

-- Events: anon sees published events only; authenticated staff keep full read/write scope
drop policy if exists "Public read events" on public.events;
drop policy if exists "Anon read published events" on public.events;
create policy "Anon read published events"
  on public.events
  for select
  to anon
  using (is_published = true);

drop policy if exists "Authenticated read events" on public.events;
create policy "Authenticated read events"
  on public.events
  for select
  to authenticated
  using (
    is_published = true
    or public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head')
  );

-- Execom Members: anon sees active roster only; authenticated tech/admin see archives too
drop policy if exists "Public read execom members" on public.execom_members;
drop policy if exists "Anon read active execom members" on public.execom_members;
create policy "Anon read active execom members"
  on public.execom_members
  for select
  to anon
  using (is_active = true);

drop policy if exists "Authenticated read execom members" on public.execom_members;
create policy "Authenticated read execom members"
  on public.execom_members
  for select
  to authenticated
  using (
    is_active = true
    or public.current_user_role() in ('admin', 'tech', 'tech-head')
  );

-- Ensure column-free minimal grants (keep existing table grants intact for Admin Portal)
grant select on public.events to anon, authenticated;
grant select on public.execom_members to anon, authenticated;
grant select on public.membership_qrs to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Restricted Public Views (security_invoker = true — PG 15+ / Supabase PG 17)
--    Projects ONLY intended public columns (excludes updated_by, *_path, etc.).
-- ----------------------------------------------------------------------------
create or replace view public.public_events
  with (security_invoker = true)
as
  select
    id,
    slug,
    site,
    status,
    title,
    description,
    event_date,
    venue,
    registration_open,
    registration_link,
    reg_fee,
    reg_deadline,
    program_coordinators,
    poster_url,
    posters,
    display_order,
    show_on_iste
  from public.events
  where is_published = true;

create or replace view public.public_execom_members
  with (security_invoker = true)
as
  select
    id,
    name,
    position,
    seniority,
    image_url,
    academic_year,
    display_order
  from public.execom_members
  where is_active = true;

create or replace view public.public_membership_qrs
  with (security_invoker = true)
as
  select
    amount,
    image_url,
    updated_at
  from public.membership_qrs;

grant select on public.public_events to anon, authenticated;
grant select on public.public_execom_members to anon, authenticated;
grant select on public.public_membership_qrs to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Hardening sanity — explicitly revoke anon writes & private table access
--    (defense in depth alongside RLS policies from schema.sql)
-- ----------------------------------------------------------------------------
revoke all on public.profiles from anon;
revoke all on public.event_deadlines from anon;
revoke insert, update, delete, truncate on public.events, public.execom_members, public.membership_qrs from anon;
revoke insert, update, delete, truncate on public.public_events, public.public_execom_members, public.public_membership_qrs from anon;

commit;
