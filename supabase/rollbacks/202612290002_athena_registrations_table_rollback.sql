-- ============================================================================
-- Rollback: 202612290002_athena_registrations_table_rollback.sql (ISTE-005)
-- WARNING:  Export rows from public.athena_event_registrations before dropping!
-- ============================================================================

begin;
drop table if exists public.athena_event_registrations;
commit;
