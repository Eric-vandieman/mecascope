-- Each owner has one cached, private AI showroom per vehicle. Access is handled by the existing authenticated Prestige API.
alter table public.meca_prestige_cars add column if not exists showroom jsonb not null default '{}'::jsonb;
