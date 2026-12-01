-- Set & Split, slice 4: test results (TRAINING_PLAN §7.5 template, T1–T4).
-- New tables follow the same rules as the first migration (own rows only, last write wins,
-- tombstones, server_updated_at pull cursor). Column names are the app's fields in snake_case.

create table public.test_sessions (
  planned_session_id text,
  week_plan_id text,
  block_id text,
  code text,
  date date,
  readiness_id text,
  meal text,
  caffeine boolean,
  filmed_by text,
  camera_still boolean,
  notes text,
  finished_at bigint
);

create table public.test_results (
  test_session_id text,
  test_key text,
  attempt integer,
  value numeric,
  unit text,
  splits jsonb,
  stroke_counts jsonb,
  breaths jsonb,
  udk_counts jsonb,
  breakout_m numeric,
  pullout_ok boolean,
  stops text,
  weight numeric,
  reps integer,
  rir numeric,
  frames integer,
  fps numeric,
  source text,
  precision numeric,
  note text
);

do $$
declare
  t text;
begin
  foreach t in array array['test_sessions', 'test_results'] loop
    execute format($f$
      alter table public.%1$I
        add column user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
        add column id text not null,
        add column updated_at bigint not null default 0,
        add column deleted boolean not null default false,
        add column server_updated_at timestamptz not null default clock_timestamp(),
        add primary key (user_id, id);

      create index %1$s_pull_idx on public.%1$I (user_id, server_updated_at);

      alter table public.%1$I enable row level security;

      create policy "Own rows only" on public.%1$I
        for all to authenticated
        using ((select auth.uid()) = user_id)
        with check ((select auth.uid()) = user_id);

      revoke all on table public.%1$I from anon;
      grant select, insert, update, delete on table public.%1$I to authenticated;

      create trigger sync_guard before insert or update on public.%1$I
        for each row execute function public.sync_guard();
    $f$, t);
  end loop;
end;
$$;
