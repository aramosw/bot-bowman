-- Set & Split: signed-in users read their own coach_access row (AUTH-8). The project grants no table
-- privileges by default, so the read needs this grant; RLS still limits it to the caller's row.
grant select on table public.coach_access to authenticated;
