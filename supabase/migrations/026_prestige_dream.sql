alter table public.meca_prestige_searches add column if not exists showroom jsonb not null default '{}'::jsonb;
