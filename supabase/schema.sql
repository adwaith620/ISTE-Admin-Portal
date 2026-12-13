-- ============================================================================
-- ISTE & Athena Admin Portal — Standalone Supabase Schema
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Profiles Table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text unique not null,
  role text not null check (role in ('admin', 'pr')) default 'pr',
  created_at timestamptz not null default now()
);

-- 2. Events Table
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  site text not null check (site in ('iste', 'athena')),
  status text not null check (status in ('ongoing', 'upcoming', 'past')),
  title text not null,
  description text,
  event_date text,
  venue text,
  registration_link text,
  poster_url text,
  poster_path text,
  posters jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events
  add column if not exists posters jsonb not null default '[]'::jsonb;

create index if not exists idx_events_site_status on public.events (site, status, created_at desc);

-- Auto-update updated_at on events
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

-- 3. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.events enable row level security;

-- Profiles RLS: admin has full access; pr can read only their own profile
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

-- Events RLS: public read; admin and pr can insert/update/delete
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
  using (public.current_user_role() in ('admin', 'pr'))
  with check (public.current_user_role() in ('admin', 'pr'));

-- 4. Storage Bucket & Policies (event-posters)
insert into storage.buckets (id, name, public)
values ('event-posters', 'event-posters', true)
on conflict (id) do nothing;

drop policy if exists "Public read event posters" on storage.objects;
create policy "Public read event posters"
  on storage.objects
  for select
  to public
  using (bucket_id = 'event-posters');

drop policy if exists "Team upload event posters" on storage.objects;
create policy "Team upload event posters"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr')
  );

drop policy if exists "Team update event posters" on storage.objects;
create policy "Team update event posters"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr')
  )
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr')
  );

drop policy if exists "Team delete event posters" on storage.objects;
create policy "Team delete event posters"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr')
  );
