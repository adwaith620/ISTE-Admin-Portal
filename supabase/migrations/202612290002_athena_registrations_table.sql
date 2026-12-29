-- ============================================================================
-- DRAFT Migration: 202612290002_athena_registrations_table.sql (ISTE-005)
-- Purpose:         Concurrency-safe PostgreSQL replacement for single-process
--                  portal-data/athena_registrations.json (eliminates race
--                  conditions across parallel serverless instances).
--
-- Status:          PREPARED FOR NEXT BATCH — DO NOT EXECUTE ON PRODUCTION YET
-- Access:          Internal only (ZERO anon access!).
--                  SELECT / UPDATE count: admin, reg, reg-head
--                  INSERT / DELETE event: admin, reg-head
-- ============================================================================

begin;

create table if not exists public.athena_event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  count integer not null default 0 check (count >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_athena_regs_event_name_unique
  on public.athena_event_registrations (lower(btrim(event_name)));

create index if not exists idx_athena_regs_created_at
  on public.athena_event_registrations (created_at asc);

drop trigger if exists trg_athena_regs_updated_at on public.athena_event_registrations;
create trigger trg_athena_regs_updated_at
before update on public.athena_event_registrations
for each row execute function public.set_updated_at();

alter table public.athena_event_registrations enable row level security;

revoke all on public.athena_event_registrations from anon;
grant select, insert, update, delete on public.athena_event_registrations to authenticated;

drop policy if exists "Reg team read athena regs" on public.athena_event_registrations;
create policy "Reg team read athena regs"
  on public.athena_event_registrations
  for select
  to authenticated
  using (public.current_user_role() in ('admin', 'reg', 'reg-head'));

drop policy if exists "Reg team update athena regs" on public.athena_event_registrations;
create policy "Reg team update athena regs"
  on public.athena_event_registrations
  for update
  to authenticated
  using (public.current_user_role() in ('admin', 'reg', 'reg-head'))
  with check (public.current_user_role() in ('admin', 'reg', 'reg-head'));

drop policy if exists "Reg admins insert athena regs" on public.athena_event_registrations;
create policy "Reg admins insert athena regs"
  on public.athena_event_registrations
  for insert
  to authenticated
  with check (public.current_user_role() in ('admin', 'reg-head'));

drop policy if exists "Reg admins delete athena regs" on public.athena_event_registrations;
create policy "Reg admins delete athena regs"
  on public.athena_event_registrations
  for delete
  to authenticated
  using (public.current_user_role() in ('admin', 'reg-head'));

commit;
