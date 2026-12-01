-- Set & Split: coach access per account (AUTH-8). With sign-ups open, the coach runs only for accounts
-- granted access here; later a payment provider's webhook grants it with credits. Users can read their
-- own row but never write one: rows are added in the dashboard or SQL editor (service role), e.g.
--   insert into public.coach_access (user_id, note)
--   select id, 'owner' from auth.users where email = '<your email>';
-- Additive: no existing table changes.

create table public.coach_access (
  user_id uuid primary key references auth.users (id) on delete cascade,
  active boolean not null default true,
  credits_gbp numeric,
  granted_at timestamptz not null default now(),
  note text
);

alter table public.coach_access enable row level security;

create policy "Read own coach access" on public.coach_access
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.coach_access from anon, authenticated;
