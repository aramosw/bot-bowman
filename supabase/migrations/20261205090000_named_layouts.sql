-- Set & Split: named layouts a Training week can follow (PLAN-6): phases, repeating patterns and
-- customised weeks. Additive: two nullable columns; null means the week type's layout. RLS is already on.

alter table public.blocks add column named_layouts jsonb;
alter table public.week_plans add column layout_id text;
