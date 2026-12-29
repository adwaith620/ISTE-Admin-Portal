-- ============================================================================
-- Rollback:  202612290001_public_website_fields_rollback.sql
-- Purpose:   Safely reverts additive objects introduced by
--            202612290001_public_website_fields.sql WITHOUT deleting any
--            historical event or execom rows (unless explicitly archived rows
--            are filtered before reverting — see warning below!).
--
-- Status:    PREPARED FOR REVIEW — DO NOT EXECUTE ON PRODUCTION WITHOUT APPROVAL
-- WARNING:   If the 2026-27 execom seed HAS already been applied, DO NOT drop
--            academic_year/is_active until you first decide whether to keep
--            both 2025-26 and 2026-27 rows visible under the old RLS policy!
--            If rolling back only the website integration, prefer reverting
--            the frontend PR and leaving these additive columns intact.
-- ============================================================================

begin;

-- 1. Drop restricted public views
drop view if exists public.public_events;
drop view if exists public.public_execom_members;
drop view if exists public.public_membership_qrs;

-- 2. Restore original permissive public SELECT policies from supabase/schema.sql
drop policy if exists "Anon read published events" on public.events;
drop policy if exists "Authenticated read events" on public.events;
drop policy if exists "Public read events" on public.events;
create policy "Public read events"
  on public.events
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Anon read active execom members" on public.execom_members;
drop policy if exists "Authenticated read execom members" on public.execom_members;
drop policy if exists "Public read execom members" on public.execom_members;
create policy "Public read execom members"
  on public.execom_members
  for select
  to anon, authenticated
  using (true);

-- 3. Drop added indexes
drop index if exists public.idx_events_site_slug_unique;
drop index if exists public.idx_events_public_feed;
drop index if exists public.idx_events_show_on_iste;
drop index if exists public.idx_execom_tenure_identity_unique;
drop index if exists public.idx_execom_public_active;
drop index if exists public.idx_execom_academic_year;

-- 4. Drop added constraints
alter table public.events drop constraint if exists events_slug_format_check;
alter table public.events drop constraint if exists events_display_order_check;
alter table public.execom_members drop constraint if exists execom_members_academic_year_check;
alter table public.execom_members drop constraint if exists execom_members_display_order_check;
alter table public.execom_members drop constraint if exists execom_members_archive_consistency_check;

-- 5. Drop added columns (schema-only rollback; existing core rows remain intact)
alter table public.events
  drop column if exists slug,
  drop column if exists reg_fee,
  drop column if exists reg_deadline,
  drop column if exists is_published,
  drop column if exists show_on_iste,
  drop column if exists display_order;

alter table public.execom_members
  drop column if exists academic_year,
  drop column if exists is_active,
  drop column if exists display_order,
  drop column if exists archived_at;

commit;
