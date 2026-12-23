create table if not exists public.meca_prestige_public_views (
 bucket timestamptz not null,
 source text not null check(source in ('facebook','instagram','linkedin','tiktok','google','mecascope','direct','other')),
 device text not null check(device in ('mobile','tablet','desktop','unknown')),
 views bigint not null default 1 check(views>0),
 primary key(bucket,source,device)
);
alter table public.meca_prestige_public_views enable row level security;
revoke all on public.meca_prestige_public_views from public, anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_public_views to service_role;
create or replace function public.meca_prestige_public_open(p_source text,p_device text) returns void language sql volatile security invoker set search_path='' as $$
 insert into public.meca_prestige_public_views(bucket,source,device) values(date_trunc('minute',now()),p_source,p_device)
 on conflict(bucket,source,device) do update set views=public.meca_prestige_public_views.views+1;
 delete from public.meca_prestige_public_views where bucket<now()-interval '180 days';
$$;
revoke all on function public.meca_prestige_public_open(text,text) from public,anon,authenticated;
grant execute on function public.meca_prestige_public_open(text,text) to service_role;
create or replace function public.meca_prestige_public_audience(p_days integer default 30)
returns jsonb language sql stable security invoker set search_path='' as $$
with bounds as (
 select ((now() at time zone 'Europe/Paris')::date-greatest(1,least(90,p_days))+1)::timestamp at time zone 'Europe/Paris' as start_at,
 (now() at time zone 'Europe/Paris')::date::timestamp at time zone 'Europe/Paris' as today_at
), automatic as (
 select bucket,source,device,views from public.meca_prestige_public_views,bounds where bucket>=least(date_trunc('minute',now())-interval '2 hours',start_at)
), historical as (
 select visite_le,visiteur_hash from public.meca_visites_site,bounds where revision_mesure=2 and chemin in ('/prestige','/prestige/','/prestige/index.html') and visite_le>=least(now()-interval '2 hours',start_at)
), a as (
 select coalesce(sum(views) filter(where bucket>=date_trunc('minute',now())-interval '1 hour'),0) as hour_views,
 coalesce(sum(views) filter(where bucket>=today_at),0) as today_views,
 coalesce(sum(views) filter(where bucket>=start_at),0) as period_views,
 coalesce(sum(views) filter(where bucket>=date_trunc('minute',now())-interval '5 minutes'),0) as recent_views from automatic,bounds
), h as (
 select count(*) filter(where visite_le>=now()-interval '1 hour') as hour_views,
 count(*) filter(where visite_le>=today_at) as today_views,
 count(*) filter(where visite_le>=start_at) as period_views,
 count(distinct visiteur_hash) filter(where visite_le>=start_at) as period_visitors from historical,bounds
), sources as (select source,sum(views) as views from automatic,bounds where bucket>=start_at group by source),
 devices as (select device,sum(views) as views from automatic,bounds where bucket>=start_at group by device)
select jsonb_build_object('hour_views',a.hour_views+h.hour_views,'today_views',a.today_views+h.today_views,'period_views',a.period_views+h.period_views,'recent_views',a.recent_views,'automatic_views',a.period_views,'historical_views',h.period_views,'historical_visitors',h.period_visitors,'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.views desc) from sources s),'[]'::jsonb),'devices',coalesce((select jsonb_agg(to_jsonb(d) order by d.views desc) from devices d),'[]'::jsonb),'as_of',now(),'measurement','aggregate') from a,h;
$$;
revoke all on function public.meca_prestige_public_audience(integer) from public,anon,authenticated;
grant execute on function public.meca_prestige_public_audience(integer) to service_role;
