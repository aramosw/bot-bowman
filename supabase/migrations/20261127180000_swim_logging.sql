-- Set & Split, slice 3: swim logging.
-- New tables follow the same rules as the first migration (own rows only, last write wins,
-- tombstones, server_updated_at pull cursor). Column names are the app's fields in snake_case.

create table public.swim_set_logs (
  session_id text,
  template_swim_set_id text,
  position integer,
  section text,
  description text,
  detail_level text,
  status text,
  reps integer,
  distance_m integer,
  set_rpe numeric,
  note text,
  first_s numeric,
  last_s numeric,
  min_s numeric,
  max_s numeric,
  sc_first integer,
  sc_last integer,
  source text,
  precision_s numeric
);

create table public.swim_reps (
  session_id text,
  swim_set_log_id text,
  rep_no integer,
  time_s numeric,
  stroke_count integer,
  condition text,
  source text,
  precision_s numeric
);

do $$
declare
  t text;
begin
  foreach t in array array['swim_set_logs', 'swim_reps'] loop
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

-- Swim template sets: rest, send-off and target.
alter table public.template_swim_sets add column rest_s integer;
alter table public.template_swim_sets add column interval_s integer;
alter table public.template_swim_sets add column target text;

-- Week-specific swim set changes, keyed by template swim set id.
alter table public.planned_sessions add column swim_overrides jsonb;
