create table public.meca_prestige_partners (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 150),
 status text not null default 'listed' check (status in ('listed','verified','excellent','inactive')),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.meca_prestige_work (
 id uuid primary key references public.meca_prestige_concierge(id) on delete cascade,
 partner_id uuid references public.meca_prestige_partners(id) on delete restrict,
 stage text not null default 'new' check(stage in ('new','sourcing','partner_wait','quote_ready','client_wait','scheduled','in_progress','done')),
 followup date,
 note text not null default '',
 quote jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);
create index meca_prestige_work_followup_idx on public.meca_prestige_work(followup) where followup is not null;
create index meca_prestige_work_partner_idx on public.meca_prestige_work(partner_id) where partner_id is not null;
alter table public.meca_prestige_partners enable row level security;
alter table public.meca_prestige_work enable row level security;
revoke all on public.meca_prestige_partners,public.meca_prestige_work from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_partners,public.meca_prestige_work to service_role;
