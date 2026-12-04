-- Set & Split: the derived test metrics the user chooses (TEST-6), e.g. the free aerobic index.
-- Additive: one new nullable column on settings; null means the app's defaults. RLS is already on.

alter table public.settings add column test_metrics jsonb;
