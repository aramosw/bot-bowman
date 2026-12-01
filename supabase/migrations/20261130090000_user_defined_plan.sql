-- Set & Split, slice 5b: a plan the user defines (SPEC D15). Blocks carry their AM / PM times and
-- week layouts; templates get a list position and can be archived; test sessions hold the tests
-- the user defines (template_tests). All additive: rows and apps from before keep working.
-- The new table follows the rules of the first migration (own rows only, last write wins,
-- tombstones, server_updated_at pull cursor).

alter table public.blocks add column slot_times jsonb;
alter table public.blocks add column layouts jsonb;
alter table public.session_templates add column position integer;
alter table public.session_templates add column archived boolean;

create table public.template_tests (
  template_id text,
  position integer,
  key text,
  label text,
  kind text,
  attempts integer,
  distance_m numeric,
  stroke text,
  splits jsonb,
  strokes jsonb,
  breaths jsonb,
  udk jsonb,
  breakout boolean,
  pullout boolean,
  stops boolean,
  frames boolean,
  bodyweight boolean,
  hint text
);

do $$
declare
  t text;
begin
  foreach t in array array['template_tests'] loop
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
