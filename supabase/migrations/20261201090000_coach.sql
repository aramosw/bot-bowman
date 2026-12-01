-- Set & Split, slice 6: the in-app coach (SPEC §9, D16, D17). Conversations, messages, proposal
-- lines, plan changes and the evidence library sync like every other table (own rows only, last
-- write wins, tombstones, server_updated_at pull cursor). coach_usage is written by the coach Edge
-- Function and read for the monthly spend (COACH-7); it isn't synced and can't be edited or deleted.
-- All additive: rows and apps from before keep working.

create table public.conversations (
  session_id text,
  kind text,
  title text,
  created_at bigint
);

create table public.messages (
  conversation_id text,
  role text,
  content text,
  proposal_ids jsonb,
  created_at bigint
);

create table public.proposals (
  created_at bigint,
  trigger text,
  batch_id text,
  conversation_id text,
  session_id text,
  target_type text,
  target_id text,
  change jsonb,
  before jsonb,
  diff text,
  warnings jsonb,
  rationale text,
  evidence_ids jsonb,
  evidence_grade text,
  source text,
  signals jsonb,
  check_text text,
  status text,
  decided_at bigint
);

create table public.plan_changes (
  proposal_id text,
  target_type text,
  target_id text,
  before jsonb,
  after jsonb,
  at bigint
);

create table public.evidence_items (
  title text,
  claim text,
  implications text,
  grade text,
  sources jsonb,
  verified boolean,
  caveats text,
  tags jsonb
);

alter table public.settings add column coach jsonb;
alter table public.settings add column niggle_advice jsonb;
alter table public.settings add column stroke_count_strokes jsonb;

do $$
declare
  t text;
begin
  foreach t in array array['conversations', 'messages', 'proposals', 'plan_changes', 'evidence_items'] loop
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

-- One row per model call, written by the coach function with the caller's token.
create table public.coach_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  month text not null,
  provider text not null,
  model text not null,
  mode text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cache_read_tokens integer not null default 0,
  cache_write_tokens integer not null default 0,
  cost_usd numeric not null default 0,
  cost_gbp numeric not null default 0
);

create index coach_usage_month_idx on public.coach_usage (user_id, month);

alter table public.coach_usage enable row level security;

create policy "Read own usage" on public.coach_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Add own usage" on public.coach_usage
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

revoke all on table public.coach_usage from anon;
revoke all on table public.coach_usage from authenticated;
grant select, insert on table public.coach_usage to authenticated;
