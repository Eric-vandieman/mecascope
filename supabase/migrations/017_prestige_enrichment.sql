alter table public.meca_prestige_cars add column if not exists passport jsonb not null default '{}'::jsonb;
alter table public.meca_prestige_cars add column if not exists valuation jsonb not null default '{}'::jsonb;
create table if not exists public.meca_prestige_concierge (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade, service text not null, message text not null, status text not null default 'pending' check(status in ('pending','contacted','closed')), created_at timestamptz not null default now());
alter table public.meca_prestige_concierge enable row level security;
revoke all on public.meca_prestige_concierge from public, anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_concierge to service_role;
