-- ============================================================================
-- Migration: 202612290003_remove_head_roles.sql
-- Purpose:   Remove all *-head portal login roles, migrate existing *-head
--            profiles to their base team role, and align RLS policies so only
--            standard team roles and admin remain.
-- ============================================================================

begin;

-- 1. Migrate any existing *-head profile roles to base team role
update public.profiles
set role = regexp_replace(role, '-head$', '')
where role like '%-head';

-- 2. Restrict profiles.role check constraint to non-head roles
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in (
    'admin',
    'pr',
    'tech',
    'finance',
    'reg',
    'pc',
    'sr',
    'design',
    'execom',
    'leap-pc',
    'doc',
    'operations'
  ));

-- 3. Update role -> team helper function
create or replace function public.current_user_team()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case public.current_user_role()
    when 'pr' then 'PR'
    when 'tech' then 'Tech'
    when 'finance' then 'Finance'
    when 'reg' then 'Registration'
    when 'pc' then 'PC'
    when 'sr' then 'SR'
    when 'design' then 'Design'
    when 'execom' then 'Execom Members'
    when 'leap-pc' then 'Leap PC'
    when 'doc' then 'Doc'
    when 'operations' then 'Operations'
    else null
  end;
$$;

-- 4. Events RLS policies
drop policy if exists "Team manage events" on public.events;
create policy "Team manage events"
  on public.events
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'pr', 'tech'))
  with check (public.current_user_role() in ('admin', 'pr', 'tech'));

drop policy if exists "Authenticated read events" on public.events;
create policy "Authenticated read events"
  on public.events
  for select
  to authenticated
  using (
    is_published = true
    or public.current_user_role() in ('admin', 'pr', 'tech')
  );

-- 5. Execom Members RLS policies
drop policy if exists "Tech and Admin manage execom members" on public.execom_members;
create policy "Tech and Admin manage execom members"
  on public.execom_members
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'tech'))
  with check (public.current_user_role() in ('admin', 'tech'));

drop policy if exists "Authenticated read execom members" on public.execom_members;
create policy "Authenticated read execom members"
  on public.execom_members
  for select
  to authenticated
  using (
    is_active = true
    or public.current_user_role() in ('admin', 'tech')
  );

-- 6. Membership QRs RLS policy
drop policy if exists "Tech and Admin manage membership qrs" on public.membership_qrs;
create policy "Tech and Admin manage membership qrs"
  on public.membership_qrs
  for all
  to authenticated
  using (public.current_user_role() in ('admin', 'tech'))
  with check (public.current_user_role() in ('admin', 'tech'));

-- 7. Event Deadlines RLS policies (admins only insert/delete)
drop policy if exists "Admins insert deadlines" on public.event_deadlines;
drop policy if exists "Admins and Heads insert deadlines" on public.event_deadlines;
create policy "Admins insert deadlines"
  on public.event_deadlines
  for insert
  to authenticated
  with check (public.current_user_role() = 'admin');

drop policy if exists "Admins delete deadlines" on public.event_deadlines;
drop policy if exists "Admins and Heads delete deadlines" on public.event_deadlines;
create policy "Admins delete deadlines"
  on public.event_deadlines
  for delete
  to authenticated
  using (public.current_user_role() = 'admin');

-- 8. Athena Registrations RLS policies (only if table exists)
do $$
begin
  if to_regclass('public.athena_event_registrations') is not null then
    execute 'drop policy if exists "Reg team read athena regs" on public.athena_event_registrations';
    execute 'create policy "Reg team read athena regs" on public.athena_event_registrations for select to authenticated using (public.current_user_role() in (''admin'', ''reg''))';

    execute 'drop policy if exists "Reg team update athena regs" on public.athena_event_registrations';
    execute 'create policy "Reg team update athena regs" on public.athena_event_registrations for update to authenticated using (public.current_user_role() in (''admin'', ''reg'')) with check (public.current_user_role() in (''admin'', ''reg''))';

    execute 'drop policy if exists "Reg admins insert athena regs" on public.athena_event_registrations';
    execute 'create policy "Reg admins insert athena regs" on public.athena_event_registrations for insert to authenticated with check (public.current_user_role() in (''admin'', ''reg''))';

    execute 'drop policy if exists "Reg admins delete athena regs" on public.athena_event_registrations';
    execute 'create policy "Reg admins delete athena regs" on public.athena_event_registrations for delete to authenticated with check (public.current_user_role() in (''admin'', ''reg''))';
  end if;
end;
$$;

-- 9. Storage RLS policies
drop policy if exists "Team upload event posters" on storage.objects;
create policy "Team upload event posters"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'tech')
  );

drop policy if exists "Team update event posters" on storage.objects;
create policy "Team update event posters"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'tech')
  )
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'tech')
  );

drop policy if exists "Team delete event posters" on storage.objects;
create policy "Team delete event posters"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('iste', 'athena')
    and public.current_user_role() in ('admin', 'pr', 'tech')
  );

drop policy if exists "Tech upload membership qrs" on storage.objects;
create policy "Tech upload membership qrs"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech')
  );

drop policy if exists "Tech update membership qrs" on storage.objects;
create policy "Tech update membership qrs"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech')
  )
  with check (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech')
  );

drop policy if exists "Tech delete membership qrs" on storage.objects;
create policy "Tech delete membership qrs"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'event-posters'
    and (storage.foldername(name))[1] in ('qr', 'execom')
    and public.current_user_role() in ('admin', 'tech')
  );

commit;
