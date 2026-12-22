alter table public.meca_prestige_directory add column if not exists doc_logo jsonb;
alter table public.meca_prestige_ad_campaigns add column if not exists logo jsonb;
create table if not exists public.meca_prestige_partner_requests (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 company text not null, offer text not null, project text not null default '',
 logo jsonb, created_at timestamptz not null default now()
);
create index if not exists prestige_partner_requests_owner_idx on public.meca_prestige_partner_requests(owner_id,created_at desc);
alter table public.meca_prestige_partner_requests enable row level security;
revoke all on public.meca_prestige_partner_requests from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_partner_requests to service_role;