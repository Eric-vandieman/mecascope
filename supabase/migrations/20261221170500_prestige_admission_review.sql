alter table public.meca_prestige_members add column if not exists admission_review jsonb not null default '{}'::jsonb;
