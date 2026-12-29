-- ============================================================================
-- Generated Seed: 202612290003_sync_2026_27_content.sql
-- Status:         PREPARED FOR REVIEW — DO NOT EXECUTE WITHOUT APPROVAL
-- Prerequisites:  1) Backup existing tables (20261229_backup_public_tables.mjs)
--                 2) Apply 202612290001_public_website_fields.sql
--                 3) Upload 60 compressed 2026-27 portraits & 3 guideline images
--                    into event-posters/ (execom/2026-27-*.jpg, iste/guidelines-*)
--                    and replace <PROJECT_REF> placeholder URLs with actual URLs.
-- Safety:         * Zero DELETE statements (2025-26 Execom archived via is_active=false)
--                 * Idempotent (safe to re-run inside a transaction)
--                 * Does NOT populate coordinator phone numbers
--                 * Does NOT auto-enable registration_open from banner visibility
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Archive 2025-26 Execom rows (soft archive, zero deletions)
-- ----------------------------------------------------------------------------
update public.execom_members
set is_active = false,
    archived_at = coalesce(archived_at, now())
where academic_year = '2025-26'
  and is_active = true;

-- Update column default so future Admin Portal inserts land in the active tenure
alter table public.execom_members
  alter column academic_year set default '2026-27';

-- ----------------------------------------------------------------------------
-- 2. Upsert 2026-27 Execom roster (61 rows, display_order 1..61)
--    Faculty Coordinator (Dr. Jessin T A) reuses existing Storage asset URL/path
--    from his archived 2025-26 row when present (zero duplicate Storage objects).
-- ----------------------------------------------------------------------------
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('CHANDANA S V', 'PROGRAM COORDINATOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-01.jpg', 'execom/2026-27-01.jpg', '2026-27', true, 1, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('GADH BEN DAVID', 'PROGRAM COORDINATOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-02.jpg', 'execom/2026-27-02.jpg', '2026-27', true, 2, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AKASH H', 'PROGRAM COORDINATOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-03.jpg', 'execom/2026-27-03.jpg', '2026-27', true, 3, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ANN NOVA', 'LEAP PROGRAM COORDINATOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-04.jpg', 'execom/2026-27-04.jpg', '2026-27', true, 4, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ABHINAND K M', 'LEAP PROGRAM COORDINATOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-05.jpg', 'execom/2026-27-05.jpg', '2026-27', true, 5, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('K A ARJUN', 'PUBLIC RELATIONS TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-06.jpg', 'execom/2026-27-06.jpg', '2026-27', true, 6, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('FARHA NAZAR', 'PUBLIC RELATIONS TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-07.jpg', 'execom/2026-27-07.jpg', '2026-27', true, 7, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ABHINAV C S', 'OPERATIONS TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-08.jpg', 'execom/2026-27-08.jpg', '2026-27', true, 8, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MEGHA SURESH', 'OPERATIONS TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-09.jpg', 'execom/2026-27-09.jpg', '2026-27', true, 9, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MOHAMMED MUSTHAFA', 'STUDENT REPRESENTATIVE', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-10.jpg', 'execom/2026-27-10.jpg', '2026-27', true, 10, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('DILDAR SULTHANA', 'STUDENT REPRESENTATIVE', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-11.jpg', 'execom/2026-27-11.jpg', '2026-27', true, 11, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ATHENASH BRIJIL', 'DESIGN TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-12.jpg', 'execom/2026-27-12.jpg', '2026-27', true, 12, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('FATHIMA NAZARIN', 'DESIGN TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-13.jpg', 'execom/2026-27-13.jpg', '2026-27', true, 13, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('GOPIKA PRASAD', 'DESIGN TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-14.jpg', 'execom/2026-27-14.jpg', '2026-27', true, 14, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('KRISHNA A V', 'DESIGN TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-15.jpg', 'execom/2026-27-15.jpg', '2026-27', true, 15, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ISHA ZIKHANDHER', 'DOCUMENTATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-16.jpg', 'execom/2026-27-16.jpg', '2026-27', true, 16, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ABHINAND SAJEEV PILLAI', 'DOCUMENTATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-17.jpg', 'execom/2026-27-17.jpg', '2026-27', true, 17, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('NIVEDITHA M', 'DOCUMENTATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-18.jpg', 'execom/2026-27-18.jpg', '2026-27', true, 18, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('JESLIA ANIL JOSE', 'DOCUMENTATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-19.jpg', 'execom/2026-27-19.jpg', '2026-27', true, 19, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MUHAMMED HISHAM A', 'TECHNICAL TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-20.jpg', 'execom/2026-27-20.jpg', '2026-27', true, 20, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ADWAITH KRISHNA M H', 'TECHNICAL TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-21.jpg', 'execom/2026-27-21.jpg', '2026-27', true, 21, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ANN LIYA SHAJI', 'REGISTRATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-22.jpg', 'execom/2026-27-22.jpg', '2026-27', true, 22, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AFLAH SHAN B', 'REGISTRATION TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-23.jpg', 'execom/2026-27-23.jpg', '2026-27', true, 23, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ABHAY DINESH', 'FINANCE TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-24.jpg', 'execom/2026-27-24.jpg', '2026-27', true, 24, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('C H SREEGANESH', 'FINANCE TEAM', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-25.jpg', 'execom/2026-27-25.jpg', '2026-27', true, 25, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('S RAHAN', 'VIDEO EDITOR', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-26.jpg', 'execom/2026-27-26.jpg', '2026-27', true, 26, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ARJUN K V', 'EXECOM MEMBERS', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-27.jpg', 'execom/2026-27-27.jpg', '2026-27', true, 27, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AYISHA RILA', 'EXECOM MEMBERS', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-28.jpg', 'execom/2026-27-28.jpg', '2026-27', true, 28, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ALIF AL SAYED', 'EXECOM MEMBERS', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-29.jpg', 'execom/2026-27-29.jpg', '2026-27', true, 29, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MUHAMMED SINAN S', 'EXECOM MEMBERS', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-30.jpg', 'execom/2026-27-30.jpg', '2026-27', true, 30, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AJEESHA SURESH', 'EXECOM MEMBERS', 'junior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-31.jpg', 'execom/2026-27-31.jpg', '2026-27', true, 31, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ABHINAV SATHEESH', 'CHAIRPERSON', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-32.jpg', 'execom/2026-27-32.jpg', '2026-27', true, 32, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('SREYA S', 'VICE CHAIRPERSON', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-33.jpg', 'execom/2026-27-33.jpg', '2026-27', true, 33, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('NASEEB E P', 'GENERAL SECRETARY', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-34.jpg', 'execom/2026-27-34.jpg', '2026-27', true, 34, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('RAYAH RUQUIAH RIZA', 'LEAP EVENT ORGANIZING LEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-35.jpg', 'execom/2026-27-35.jpg', '2026-27', true, 35, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AMRUTHA R', 'LEAP EVENT ORGANIZING LEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-36.jpg', 'execom/2026-27-36.jpg', '2026-27', true, 36, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ANURAG PS', 'EVENT ORGANIZING LEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-37.jpg', 'execom/2026-27-37.jpg', '2026-27', true, 37, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('SREEGAURI G UNNITHAN', 'EVENT ORGANIZING LEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-38.jpg', 'execom/2026-27-38.jpg', '2026-27', true, 38, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AKHIL V V', 'STUDENT REPRESENTATIVE HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-39.jpg', 'execom/2026-27-39.jpg', '2026-27', true, 39, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MYIESHA MOHAMED SHAFI', 'STUDENT REPRESENTATIVE HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-40.jpg', 'execom/2026-27-40.jpg', '2026-27', true, 40, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('FARISH BASHEER', 'STUDENT REPRESENTATIVE HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-41.jpg', 'execom/2026-27-41.jpg', '2026-27', true, 41, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MOHAMMED NAS NISHAD', 'PUBLIC RELATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-42.jpg', 'execom/2026-27-42.jpg', '2026-27', true, 42, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ANAGHA E', 'PUBLIC RELATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-43.jpg', 'execom/2026-27-43.jpg', '2026-27', true, 43, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MOHAMMED SHAHAM CP', 'PUBLIC RELATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-44.jpg', 'execom/2026-27-44.jpg', '2026-27', true, 44, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('SHIVANG RAJEEVAN', 'REGISTRATION HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-45.jpg', 'execom/2026-27-45.jpg', '2026-27', true, 45, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('FARHANA N', 'REGISTRATION HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-46.jpg', 'execom/2026-27-46.jpg', '2026-27', true, 46, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ARYA K S', 'FINANCE HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-47.jpg', 'execom/2026-27-47.jpg', '2026-27', true, 47, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MALAVIKA SHREEKUMAR', 'FINANCE HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-48.jpg', 'execom/2026-27-48.jpg', '2026-27', true, 48, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MUHAMMED RISHAD MP', 'DESIGN HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-49.jpg', 'execom/2026-27-49.jpg', '2026-27', true, 49, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('FATHIMA ABDULLA', 'DESIGN HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-50.jpg', 'execom/2026-27-50.jpg', '2026-27', true, 50, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('NIYA FATHIMA', 'DESIGN HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-51.jpg', 'execom/2026-27-51.jpg', '2026-27', true, 51, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('MUHAMMAD SALMAN I S', 'DESIGN HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-52.jpg', 'execom/2026-27-52.jpg', '2026-27', true, 52, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('SHAMIL ROSHAN N', 'TECHNICAL HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-53.jpg', 'execom/2026-27-53.jpg', '2026-27', true, 53, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ANURENJ AR', 'TECHNICAL HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-54.jpg', 'execom/2026-27-54.jpg', '2026-27', true, 54, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AVANTHIKA S', 'DOCUMENTATION HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-55.jpg', 'execom/2026-27-55.jpg', '2026-27', true, 55, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('ALIYA S', 'DOCUMENTATION HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-56.jpg', 'execom/2026-27-56.jpg', '2026-27', true, 56, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('AMALU SHIRALI SHAMSUDEEN', 'DOCUMENTATION HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-57.jpg', 'execom/2026-27-57.jpg', '2026-27', true, 57, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('DIYA RAVI', 'OPERATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-58.jpg', 'execom/2026-27-58.jpg', '2026-27', true, 58, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('SINAN IBRAHIM', 'OPERATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-59.jpg', 'execom/2026-27-59.jpg', '2026-27', true, 59, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
values ('HADEE MUHAMMED', 'OPERATIONS HEAD', 'senior', 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-60.jpg', 'execom/2026-27-60.jpg', '2026-27', true, 60, null)
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, image_url = excluded.image_url, image_path = excluded.image_path, is_active = true, display_order = excluded.display_order, archived_at = null;
insert into public.execom_members (name, position, seniority, image_url, image_path, academic_year, is_active, display_order, archived_at)
select
  'Dr. Jessin T A',
  'Faculty Coordinator',
  'faculty',
  coalesce((select image_url from public.execom_members where academic_year = '2025-26' and seniority = 'faculty' and lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim('Dr. Jessin T A'), '\s+', ' ', 'g')) limit 1), 'https://<PROJECT_REF>.supabase.co/storage/v1/object/public/event-posters/execom/2026-27-61.jpg'),
  coalesce((select image_path from public.execom_members where academic_year = '2025-26' and seniority = 'faculty' and lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim('Dr. Jessin T A'), '\s+', ' ', 'g')) limit 1), 'execom/2026-27-61.jpg'),
  '2026-27', true, 61, null
on conflict (academic_year, seniority, (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))))
do update set position = excluded.position, is_active = true, display_order = excluded.display_order, archived_at = null;

-- ----------------------------------------------------------------------------
-- 3. Reconcile all 24 ISTE website events (UPDATE by site + normalized title)
--    * registration_open is NOT flipped true automatically from banner visibility.
--    * program_coordinators phone numbers are NOT populated without consent.
--    * venues are NOT invented (left null where absent).
--    * Noctyra & LiguéX live under site='athena', status='latest' and receive
--      show_on_iste = true so the ISTE Latest Events carousel includes them.
-- ----------------------------------------------------------------------------
-- [iste:ongoing] Blender (slug=blender-26)
update public.events
set slug = 'blender-26',
    reg_fee = coalesce('Free (ISTE Members) / ₹50 (Non-ISTE Members)', reg_fee),
    reg_deadline = coalesce('10 July 2026', reg_deadline),
    event_date = coalesce(event_date, '11 July 2026'),
    show_on_iste = false,
    display_order = 1
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Blender', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:ongoing] Practical AI - RAG+LLM (slug=rag-26)
update public.events
set slug = 'rag-26',
    reg_fee = coalesce('Free (ISTE Members) / ₹50 (Non-ISTE Members)', reg_fee),
    reg_deadline = coalesce('26 June 2026', reg_deadline),
    event_date = coalesce(event_date, '27 June 2026'),
    show_on_iste = false,
    display_order = 2
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Practical AI - RAG+LLM', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:ongoing] Adobe Premiere Pro (slug=adobe-pr-26, guideline=/event/adobe/guidelines.jpeg)
update public.events
set slug = 'adobe-pr-26',
    reg_fee = coalesce('Free (ISTE Members) / ₹50 (Non-ISTE Members)', reg_fee),
    reg_deadline = coalesce('2 July 2026', reg_deadline),
    event_date = coalesce(event_date, '4 July 2026'),
    show_on_iste = false,
    display_order = 3
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Adobe Premiere Pro', '[^a-zA-Z0-9]', '', 'g'));
-- TODO (Phase 3B apply): upload public/event/adobe/guidelines.jpeg -> event-posters/iste/guideline-adobe-pr-26.jpeg and append { url, path, label: 'Guidelines' } to posters[] (preserving existing primary poster).

-- [iste:ongoing] GitHub (slug=git-26, guideline=/event/github/github-guideline.jpeg)
update public.events
set slug = 'git-26',
    reg_fee = coalesce('Free (ISTE Members) / ₹50 (Non-ISTE Members)', reg_fee),
    reg_deadline = coalesce('19 July 2026', reg_deadline),
    event_date = coalesce(event_date, '21 July 2026'),
    show_on_iste = false,
    display_order = 4
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('GitHub', '[^a-zA-Z0-9]', '', 'g'));
-- TODO (Phase 3B apply): upload public/event/github/github-guideline.jpeg -> event-posters/iste/guideline-git-26.jpeg and append { url, path, label: 'Guidelines' } to posters[] (preserving existing primary poster).

-- [iste:ongoing] MATLAB (slug=mat-26)
update public.events
set slug = 'mat-26',
    reg_fee = coalesce('Free (ISTE Members) / ₹50 (Non-ISTE Members)', reg_fee),
    reg_deadline = coalesce('22 July 2026', reg_deadline),
    event_date = coalesce(event_date, '23 July, 2026'),
    show_on_iste = false,
    display_order = 5
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('MATLAB', '[^a-zA-Z0-9]', '', 'g'));

-- [athena:latest] Noctyra (slug=noctyra-26)
update public.events
set slug = 'noctyra-26',
    reg_fee = coalesce('₹30', reg_fee),
    reg_deadline = coalesce('03 February 2026', reg_deadline),
    event_date = coalesce(event_date, '04 February 2026'),
    show_on_iste = true,
    display_order = 1
where site = 'athena'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Noctyra', '[^a-zA-Z0-9]', '', 'g'));

-- [athena:latest] LiguéX (slug=liguex-26, guideline=/event/liguex/guidelines.jpeg)
update public.events
set slug = 'liguex-26',
    reg_fee = coalesce('₹30', reg_fee),
    reg_deadline = coalesce('09 February 2026', reg_deadline),
    event_date = coalesce(event_date, '10 February 2026'),
    show_on_iste = true,
    display_order = 2
where site = 'athena'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('LiguéX', '[^a-zA-Z0-9]', '', 'g'));
-- TODO (Phase 3B apply): upload public/event/liguex/guidelines.jpeg -> event-posters/iste/guideline-liguex-26.jpeg and append { url, path, label: 'Guidelines' } to posters[] (preserving existing primary poster).

-- [iste:past] Level Up Python (slug=level-up-python)
update public.events
set slug = 'level-up-python',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 1
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Level Up Python', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] EXCEL (slug=excel)
update public.events
set slug = 'excel',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 2
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('EXCEL', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] LATEX (slug=latex)
update public.events
set slug = 'latex',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 3
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('LATEX', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] ReWired (slug=rewired)
update public.events
set slug = 'rewired',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 4
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('ReWired', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Netblaze (slug=netblaze)
update public.events
set slug = 'netblaze',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 5
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Netblaze', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Owl’s Castle (slug=owl-s-castle)
update public.events
set slug = 'owl-s-castle',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 6
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Owl’s Castle', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] No Way Home (slug=no-way-home)
update public.events
set slug = 'no-way-home',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 7
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('No Way Home', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Multi Mod (slug=multi-mod)
update public.events
set slug = 'multi-mod',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 8
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Multi Mod', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Dribble and Shoot (slug=dribble-and-shoot)
update public.events
set slug = 'dribble-and-shoot',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 9
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Dribble and Shoot', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Grafix (slug=grafix)
update public.events
set slug = 'grafix',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 10
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Grafix', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Blindspot (slug=blindspot)
update public.events
set slug = 'blindspot',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 11
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Blindspot', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Introduction to Power BI (slug=powerbi-26)
update public.events
set slug = 'powerbi-26',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 12
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Introduction to Power BI', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] CYBER SIEGE (slug=cyber-siege)
update public.events
set slug = 'cyber-siege',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 13
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('CYBER SIEGE', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Game of Life (slug=game-of-life)
update public.events
set slug = 'game-of-life',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 14
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Game of Life', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] Level Up Photoshop (slug=level-up-photoshop)
update public.events
set slug = 'level-up-photoshop',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 15
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('Level Up Photoshop', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] ANSYS (slug=ansys)
update public.events
set slug = 'ansys',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 16
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('ANSYS', '[^a-zA-Z0-9]', '', 'g'));

-- [iste:past] NOVA $ (slug=nova)
update public.events
set slug = 'nova',
    reg_fee = coalesce(null, reg_fee),
    reg_deadline = coalesce(null, reg_deadline),
    show_on_iste = false,
    display_order = 17
where site = 'iste'
  and lower(regexp_replace(title, '[^a-zA-Z0-9]', '', 'g')) = lower(regexp_replace('NOVA $', '[^a-zA-Z0-9]', '', 'g'));

commit;
