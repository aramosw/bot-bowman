-- Set & Split: tables mirrored from the app's local Dexie database.
--
-- Every table holds one user's rows only:
--   * primary key (user_id, id), user_id defaults to the signed-in user;
--   * row-level security: a signed-in user can read and write only their own rows; anon gets nothing;
--   * updated_at = the client's write time (ms). An update carrying an older updated_at than the stored
--     row is skipped, so a late offline edit can't overwrite a newer one (last write wins);
--   * deleted = tombstone, so deletions reach other devices;
--   * server_updated_at = when the server last changed the row: the pull cursor.
-- Column names are the app's camelCase field names in snake_case ("order" is stored as "position").

create table public.blocks (
  name text,
  start_date date,
  end_date date
);

create table public.week_plans (
  block_id text,
  week_no integer,
  start_date date,
  type text,
  notes text
);

create table public.session_templates (
  code text,
  name text,
  kind text
);

create table public.template_exercises (
  template_id text,
  exercise_id text,
  position integer,
  sets integer,
  rep_min numeric,
  rep_max numeric,
  target_rir numeric,
  rest_s integer,
  notes text
);

create table public.template_swim_sets (
  template_id text,
  position integer,
  section text,
  reps integer,
  distance_m integer,
  stroke text,
  description text
);

create table public.planned_sessions (
  week_plan_id text,
  template_id text,
  date date,
  slot text,
  status text,
  moved_to_date date,
  overrides jsonb
);

create table public.exercises (
  name text,
  unit text,
  category text,
  fatigue_marker boolean
);

create table public.sessions (
  planned_session_id text,
  template_id text,
  date date,
  slot text,
  kind text,
  started_at bigint,
  finished_at bigint,
  duration_min numeric,
  session_rpe numeric,
  srpe numeric,
  notes text,
  origin text
);

create table public.exercise_logs (
  session_id text,
  template_exercise_id text,
  exercise_id text,
  position integer,
  status text,
  substituted_for_exercise_id text
);

create table public.set_logs (
  session_id text,
  exercise_log_id text,
  exercise_id text,
  set_no integer,
  weight numeric,
  reps numeric,
  value numeric,
  rir numeric,
  note text,
  carry_forward boolean,
  source text,
  precision numeric,
  frames integer,
  fps numeric
);

create table public.readiness (
  date date,
  sleep integer,
  soreness integer,
  stress integer,
  motivation integer,
  note text
);

-- Last write wins, and stamp the pull cursor.
create function public.sync_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- keep the newer stored row
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- Sync columns, keys, security and the trigger, the same on every table.
do $$
declare
  t text;
begin
  foreach t in array array[
    'blocks', 'week_plans', 'session_templates', 'template_exercises', 'template_swim_sets',
    'planned_sessions', 'exercises', 'sessions', 'exercise_logs', 'set_logs', 'readiness'
  ] loop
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
