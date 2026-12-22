create table if not exists public.meca_prestige_dossier_files (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.meca_prestige_concierge(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 name text not null, mime text not null check(mime in ('application/pdf','image/jpeg','image/png','image/webp')),
 data text not null, created_at timestamptz not null default now()
);
create index if not exists prestige_dossier_files_request on public.meca_prestige_dossier_files(request_id);
create table if not exists public.meca_prestige_dossier_followups (
 request_id uuid primary key references public.meca_prestige_concierge(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 status text not null check(status in ('needs_info','submitted','cancelled')),
 message text not null default '', response text not null default '', history jsonb not null default '[]',
 updated_at timestamptz not null default now()
);
alter table public.meca_prestige_dossier_files enable row level security;
alter table public.meca_prestige_dossier_followups enable row level security;
revoke all on public.meca_prestige_dossier_files,public.meca_prestige_dossier_followups from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_dossier_files,public.meca_prestige_dossier_followups to service_role;
alter table public.meca_prestige_admin_documents add column if not exists owner_id uuid references public.meca_prestige_members(user_id) on delete set null,
 add column if not exists dossier_id uuid references public.meca_prestige_concierge(id) on delete set null,
 add column if not exists published_at timestamptz, add column if not exists member_decision text check(member_decision in ('accepted','refused')),
 add column if not exists decided_at timestamptz;
alter table public.meca_prestige_ad_campaigns add column if not exists sector text, add column if not exists request_id uuid references public.meca_prestige_partner_requests(id) on delete set null;
create or replace function public.meca_ads_no_overlap() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='confirmed' and new.placement<>'directory' then
 perform pg_advisory_xact_lock(hashtext('prestige-ad-slot:'||new.placement));
 if exists(select 1 from meca_prestige_ad_campaigns x where x.id<>new.id and x.status='confirmed' and x.placement=new.placement and x.start_on<=new.end_on and x.end_on>=new.start_on) then raise exception 'Emplacement déjà réservé sur cette période'; end if;
 if new.sector in ('real_estate','watchmaking','car_insurance') then
 perform pg_advisory_xact_lock(hashtext('prestige-ad-sector:'||new.sector));
 if exists(select 1 from meca_prestige_ad_campaigns x where x.id<>new.id and x.status='confirmed' and x.placement<>'directory' and x.sector=new.sector and lower(trim(x.company))<>lower(trim(new.company)) and x.start_on<=new.end_on and x.end_on>=new.start_on) then raise exception 'Exclusivité sectorielle déjà réservée'; end if;
 end if;
 end if;
 return new;
end $$;
drop trigger if exists meca_ads_no_overlap on public.meca_prestige_ad_campaigns;
create trigger meca_ads_no_overlap before insert or update of placement,start_on,end_on,status,company,sector on public.meca_prestige_ad_campaigns for each row execute function public.meca_ads_no_overlap();

alter table public.meca_prestige_partner_requests add column if not exists sector text check(sector in ('real_estate','watchmaking','car_insurance','other'));
