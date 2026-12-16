-- ============================================================================
-- ISTE & Athena Admin Portal — Standalone Supabase Schema
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Profiles Table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text unique not null,
  role text not null check (role in (
    'admin',
    'pr', 'pr-head',
    'tech', 'tech-head',
    'finance', 'finance-head',
    'reg', 'reg-head',
    'pc', 'pc-head',
    'sr', 'sr-head',
    'design', 'design-head',
    'execom',
    'leap-pc', 'leap-pc-head',
    'doc', 'doc-head',
    'operations', 'operations-head'
  )) default 'pr',
  created_at timestamptz not null default now()
);

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in (
    'admin',
    'pr', 'pr-head',
    'tech', 'tech-head',
    'finance', 'finance-head',
    'reg', 'reg-head',
    'pc', 'pc-head',
    'sr', 'sr-head',
    'design', 'design-head',
    'execom',
    'leap-pc', 'leap-pc-head',
    'doc', 'doc-head',
    'operations', 'operations-head'
  ));

-- 2. Events Table
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  site text not null check (site in ('iste', 'athena')),
  status text not null check (status in ('ongoing', 'latest', 'upcoming', 'past')),
  title text not null,
  description text,
  event_date text,
  venue text,
  registration_open boolean not null default false,
  registration_link text,
  program_coordinators jsonb not null default '[]'::jsonb,
  poster_url text,
  poster_path text,
  posters jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events
  add column if not exists posters jsonb not null default '[]'::jsonb;
alter table public.events
  add column if not exists program_coordinators jsonb not null default '[]'::jsonb;
alter table public.events
  add column if not exists registration_open boolean not null default false;
alter table public.events drop constraint if exists events_status_check;
alter table public.events
  add constraint events_status_check check (status in ('ongoing', 'latest', 'upcoming', 'past'));

create index if not exists idx_events_site_status on public.events (site, status, created_at desc);

-- Auto-update updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
before update on public.events
for each row execute function public.set_updated_at();

-- Helper function to read current user's role without RLS recursion
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Helper function mapping role to deadline team
create or replace function public.current_user_team()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case public.current_user_role()
    when 'pr' then 'PR'
    when 'pr-head' then 'PR'
    when 'tech' then 'Tech'
    when 'tech-head' then 'Tech'
    when 'finance' then 'Finance'
    when 'finance-head' then 'Finance'
    when 'reg' then 'Registration'
    when 'reg-head' then 'Registration'
    when 'pc' then 'PC'
    when 'pc-head' then 'PC'
    when 'sr' then 'SR'
    when 'sr-head' then 'SR'
    when 'design' then 'Design'
    when 'design-head' then 'Design'
    when 'execom' then 'Execom Members'
    when 'leap-pc' then 'Leap PC'
    when 'leap-pc-head' then 'Leap PC'
    when 'doc' then 'Doc'
    when 'doc-head' then 'Doc'
    when 'operations' then 'Operations'
    when 'operations-head' then 'Operations'
    else null
  end;
$$;

-- 3. Membership QR Codes Table (700, 600, 500, 400, 300)
create table if not exists public.membership_qrs (
  amount integer primary key check (amount in (700, 600, 500, 400, 300)),
  image_url text,
  image_path text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_membership_qrs_updated_at on public.membership_qrs;
create trigger trg_membership_qrs_updated_at
before update on public.membership_qrs
for each row execute function public.set_updated_at();

-- 4. Event Deadlines Table
create table if not exists public.event_deadlines (
  id uuid primary key default gen_random_uuid(),
  event_title text not null,
  team text not null check (team in (
    'Common', 'Tech', 'PC', 'PR', 'SR', 'Finance', 'Design',
    'Execom Members', 'Registration', 'Leap PC', 'Doc', 'Operations'
  )),
  task_title text not null,
  due_date text not null,
  status_note text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.event_deadlines
  add column if not exists checklist jsonb not null default '[]'::jsonb;

drop trigger if exists trg_event_deadlines_updated_at on public.event_deadlines;
create trigger trg_event_deadlines_updated_at
before update on public.event_deadlines
for each row execute function public.set_updated_at();

-- Prevent non-admin users from modifying protected deadline fields
create or replace function public.protect_deadline_fields()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and public.current_user_role() <> 'admin' then
    if new.id is distinct from old.id
      or new.event_title is distinct from old.event_title
      or new.team is distinct from old.team
      or new.task_title is distinct from old.task_title
      or new.due_date is distinct from old.due_date
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Only admins can modify deadline metadata fields.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_event_deadlines_protect_fields on public.event_deadlines;
create trigger trg_event_deadlines_protect_fields
before update on public.event_deadlines
for each row execute function public.protect_deadline_fields();

-- 5. Execom Members Table
create table if not exists public.execom_members (
  id bigserial primary key,
  name text not null,
  position text not null,
  seniority text not null check (seniority in ('senior', 'junior', 'faculty')),
  image_url text not null,
  image_path text,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_execom_members_updated_at on public.execom_members;
create trigger trg_execom_members_updated_at
before update on public.execom_members
for each row execute function public.set_updated_at();

-- 6. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.membership_qrs enable row level security;
alter table public.event_deadlines enable row level security;
alter table public.execom_members enable row level security;

grant select on public.execom_members to anon, authenticated;
grant insert, update, delete on public.execom_members to authenticated;
grant usage, select on sequence public.execom_members_id_seq to authenticated;

-- Profiles RLS: admin has full access; users can read only their own profile
drop policy if exists "Admins full access on profiles" on public.profiles;
create policy "Admins full access on profiles"
  on public.profiles
  for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Events RLS: public read; admin, pr, pr-head, tech, tech-head can insert/update/delete
drop policy if exists "Public read events" on public.events;
create policy "Public read events"
  on public.events
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Team manage events" on public.events;
create policy "Team manage events"
  on public.events
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head'))
  with check (public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head'));

-- Execom Members RLS: public read; admin, tech, tech-head can manage
drop policy if exists "Public read execom members" on public.execom_members;
create policy "Public read execom members"
  on public.execom_members
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Tech and Admin manage execom members" on public.execom_members;
create policy "Tech and Admin manage execom members"
  on public.execom_members
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'tech', 'tech-head'))
  with check (public.current_user_role() in ('admin', 'tech', 'tech-head'));

-- Membership QRs RLS: public read; admin, tech, tech-head can manage
drop policy if exists "Public read membership qrs" on public.membership_qrs;
create policy "Public read membership qrs"
  on public.membership_qrs
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Tech and Admin manage membership qrs" on public.membership_qrs;
create policy "Tech and Admin manage membership qrs"
  on public.membership_qrs
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'tech', 'tech-head'))
  with check (public.current_user_role() in ('admin', 'tech', 'tech-head'));

-- Event Deadlines RLS: team-isolated read/update; admins & own-team heads can insert/delete
drop policy if exists "Authenticated read deadlines" on public.event_deadlines;
create policy "Authenticated read deadlines"
  on public.event_deadlines
  for select
  to authenticated
  using (
    public.current_user_role() = 'admin'
    or team = 'Common'
    or team = public.current_user_team()
  );

drop policy if exists "Admins insert deadlines" on public.event_deadlines;
drop policy if exists "Admins and Heads insert deadlines" on public.event_deadlines;
create policy "Admins and Heads insert deadlines"
  on public.event_deadlines
  for insert
  to authenticated
  with check (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() like '%-head'
      and team = public.current_user_team()
    )
  );

drop policy if exists "Admins delete deadlines" on public.event_deadlines;
drop policy if exists "Admins and Heads delete deadlines" on public.event_deadlines;
create policy "Admins and Heads delete deadlines"
  on public.event_deadlines
  for delete
  to authenticated
  using (
    public.current_user_role() = 'admin'
    or (
      public.current_user_role() like '%-head'
      and team = public.current_user_team()
    )
  );

drop policy if exists "Members update deadline status" on public.event_deadlines;
create policy "Members update deadline status"
  on public.event_deadlines
  for update
  to authenticated
  using (
    public.current_user_role() = 'admin'
    or team = 'Common'
    or team = public.current_user_team()
  )
  with check (
    public.current_user_role() = 'admin'
    or team = 'Common'
    or team = public.current_user_team()
  );

-- 6. Storage Buckets & Policies
insert into storage.buckets (id, name, public)
values ('event-posters', 'event-posters', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('portal-data', 'portal-data', false)
on conflict (id) do nothing;

drop policy if exists "Public read event posters" on storage.objects;
create policy "Public read event posters"
  on storage.objects
  for select
  to public
  using (bucket_id = 'event-posters');

-- Event posters (iste, athena): admin, pr, pr-head, tech, tech-head
drop policy if exists "Team upload event posters" on storage.objects;
create policy "Team upload event posters"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head')
  );

drop policy if exists "Team update event posters" on storage.objects;
create policy "Team update event posters"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head')
  )
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head')
  );

drop policy if exists "Team delete event posters" on storage.objects;
create policy "Team delete event posters"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'pr-head', 'tech', 'tech-head')
  );

-- Membership QR & Execom images (qr/, execom/): admin, tech, tech-head only
drop policy if exists "Tech upload membership qrs" on storage.objects;
create policy "Tech upload membership qrs"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech', 'tech-head')
  );

drop policy if exists "Tech update membership qrs" on storage.objects;
create policy "Tech update membership qrs"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech', 'tech-head')
  )
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech', 'tech-head')
  );

drop policy if exists "Tech delete membership qrs" on storage.objects;
create policy "Tech delete membership qrs"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech', 'tech-head')
  );
