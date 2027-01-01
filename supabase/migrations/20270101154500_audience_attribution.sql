-- Enrichissement non destructif des visites existantes ; les lignes anciennes restent NULL.
alter table public.meca_visites_site
  add column if not exists view_id uuid,
  add column if not exists source text,
  add column if not exists referrer_host text,
  add column if not exists country_code text,
  add column if not exists device text,
  add column if not exists active_seconds integer check (active_seconds between 0 and 1800);
create unique index if not exists meca_visites_site_view_id_idx on public.meca_visites_site(view_id) where view_id is not null;
-- Prestige conserve sa mesure d'audience agrégée, sans identifiant de navigateur.
create table if not exists public.meca_prestige_attribution_daily (
 jour date not null, source text not null, referrer_host text not null, country_code text not null, device text not null,
 views bigint not null default 1, primary key(jour,source,referrer_host,country_code,device)
);
alter table public.meca_prestige_attribution_daily enable row level security;
revoke all on table public.meca_prestige_attribution_daily from public,anon,authenticated;
grant select,insert,update,delete on table public.meca_prestige_attribution_daily to service_role;
create or replace function public.meca_prestige_attribution_open(p_legacy_source text,p_device text,p_source text,p_host text,p_country text)
returns void language sql set search_path = '' as $$
 select public.meca_prestige_public_open(p_legacy_source,p_device);
 insert into public.meca_prestige_attribution_daily(jour,source,referrer_host,country_code,device)
 values((now() at time zone 'Europe/Paris')::date,p_source,p_host,p_country,p_device)
 on conflict(jour,source,referrer_host,country_code,device) do update set views=public.meca_prestige_attribution_daily.views+1;
 delete from public.meca_prestige_attribution_daily where jour < (now() at time zone 'Europe/Paris')::date-180;
$$;
revoke all on function public.meca_prestige_attribution_open(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.meca_prestige_attribution_open(text,text,text,text,text) to service_role;
create or replace function public.meca_admin_audience_sources(p_jours integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/Paris')::date;
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise insufficient_privilege using message='Administration réservée'; end if;
 if p_jours not in (1,2,7,30,90) then raise exception 'Période non autorisée'; end if;
 return (
 with v as (select visiteur_hash,chemin,jour,source,referrer_host,country_code,device,active_seconds from public.meca_visites_site where jour between today-p_jours+1 and today),
 groups as (
  select 'sources' k,coalesce(source,'not_measured') label,count(*) views,count(distinct visiteur_hash) visitors from v group by 2
  union all select 'domains',referrer_host,count(*),count(distinct visiteur_hash) from v where referrer_host is not null group by 2
  union all select 'countries',coalesce(country_code,'unknown'),count(*),count(distinct visiteur_hash) from v where source is not null group by 2
  union all select 'devices',coalesce(device,'unknown'),count(*),count(distinct visiteur_hash) from v where source is not null group by 2
  union all select 'pages',chemin,count(*),count(distinct visiteur_hash) from v group by 2
  union all select 'prestige_sources',source,sum(views),null::bigint from public.meca_prestige_attribution_daily where jour between today-p_jours+1 and today group by 2
  union all select 'prestige_domains',referrer_host,sum(views),null::bigint from public.meca_prestige_attribution_daily where jour between today-p_jours+1 and today and referrer_host<>'' group by 2
  union all select 'prestige_countries',country_code,sum(views),null::bigint from public.meca_prestige_attribution_daily where jour between today-p_jours+1 and today group by 2
  union all select 'prestige_devices',device,sum(views),null::bigint from public.meca_prestige_attribution_daily where jour between today-p_jours+1 and today group by 2
 ), ranked as (select *,row_number() over(partition by k order by views desc,label) rn from groups),
 j as (select k,jsonb_agg(jsonb_build_object('label',label,'views',views,'visitors',visitors) order by views desc,label) items from ranked where rn<=50 group by k)
 select jsonb_build_object('days',p_jours,'views',(select count(*) from v),'visitors',(select count(distinct visiteur_hash) from v),
 'measured',(select count(*) from v where source is not null),'not_measured',(select count(*) from v where source is null),
 'active_average',(select round(avg(active_seconds)) from v where active_seconds is not null),
 'active_30s',(select count(*) from v where active_seconds>=30),'active_measured',(select count(*) from v where active_seconds is not null),
 'unknown_device',(select count(*) from v where device='unknown'),
 'prestige_measured',(select coalesce(sum(views),0) from public.meca_prestige_attribution_daily where jour between today-p_jours+1 and today),
 'groups',coalesce((select jsonb_object_agg(k,items) from j),'{}'::jsonb))
 );
end $$;
revoke all on function public.meca_admin_audience_sources(integer) from public,anon;
grant execute on function public.meca_admin_audience_sources(integer) to authenticated;
