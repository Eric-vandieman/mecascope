create table if not exists public.meca_prestige_terrain_contacts (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 first_name text not null, last_name text not null, email text not null, phone text not null,
 event_name text not null, vehicle text not null default '', notes text not null default '', status text not null default 'interested' check(status in ('interested','thinking','presented','registered','closed')),
 followup_date date, consent_at timestamptz not null
);
alter table public.meca_prestige_terrain_contacts enable row level security;
revoke all on public.meca_prestige_terrain_contacts from public, anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_terrain_contacts to service_role;
create table if not exists public.meca_prestige_terrain_image_jobs (id uuid primary key default gen_random_uuid(), owner_id uuid not null, created_at timestamptz not null default now());
alter table public.meca_prestige_terrain_image_jobs enable row level security;
revoke all on public.meca_prestige_terrain_image_jobs from public, anon, authenticated;
grant select,insert,delete on public.meca_prestige_terrain_image_jobs to service_role;