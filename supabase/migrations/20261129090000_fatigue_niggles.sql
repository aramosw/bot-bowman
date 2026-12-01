-- Set & Split, slice 5: niggles (MOB-1), settings (fatigue thresholds, FAT-3), session moves
-- (DASH-9) and main lifts (gym_harder signal). New tables follow the rules of the first
-- migration (own rows only, last write wins, tombstones, server_updated_at pull cursor).

create table public.niggles (
  body_area text,
  severity integer,
  start_date date,
  end_date date,
  note text
);

create table public.settings (
  thresholds jsonb
);

alter table public.planned_sessions add column moved_from_date date;
alter table public.planned_sessions add column moved_from_slot text;
alter table public.exercises add column main_lift boolean;

do $$
declare
  t text;
begin
  foreach t in array array['niggles', 'settings'] loop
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
