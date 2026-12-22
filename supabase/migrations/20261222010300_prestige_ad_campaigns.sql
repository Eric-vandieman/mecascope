create table public.meca_prestige_ad_campaigns (
 id uuid primary key default gen_random_uuid(), company text not null, owner_id uuid, plan text not null, placement text not null, monthly_cents integer not null check(monthly_cents>0), start_on date not null, end_on date not null check(end_on>start_on), paid_through date, status text not null default 'draft' check(status in ('draft','confirmed','paused','ended')), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), note text not null default '');
alter table public.meca_prestige_ad_campaigns enable row level security;
revoke all on public.meca_prestige_ad_campaigns from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_ad_campaigns to service_role;