-- Set & Split: test sessions count towards the weekly load (DASH-5). A test session gets a session RPE
-- and a duration like a logged session; its sRPE counts towards swim or gym (`load_kind`).
-- Additive: new nullable columns only.

alter table public.test_sessions add column session_rpe numeric;
alter table public.test_sessions add column duration_min numeric;
alter table public.test_sessions add column srpe numeric;
alter table public.test_sessions add column load_kind text;
