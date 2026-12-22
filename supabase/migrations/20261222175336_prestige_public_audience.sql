create or replace function public.meca_prestige_public_audience(p_days integer default 30)
returns jsonb language sql stable security invoker set search_path = '' as $$
with visits as (
 select visiteur_hash,visite_le from public.meca_visites_site
 where revision_mesure=2 and chemin in ('/prestige','/prestige/','/prestige/index.html')
 and visite_le >= least(now()-interval '1 hour', ((now() at time zone 'Europe/Paris')::date-greatest(1,least(90,p_days))+1)::timestamp at time zone 'Europe/Paris')
), p as (
 select count(*) filter(where visite_le>=now()-interval '1 hour') as hour_views,
 count(distinct visiteur_hash) filter(where visite_le>=now()-interval '1 hour') as hour_visitors,
 count(*) filter(where (visite_le at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date) as today_views,
 count(distinct visiteur_hash) filter(where (visite_le at time zone 'Europe/Paris')::date=(now() at time zone 'Europe/Paris')::date) as today_visitors,
 count(*) filter(where (visite_le at time zone 'Europe/Paris')::date>=(now() at time zone 'Europe/Paris')::date-greatest(1,least(90,p_days))+1) as period_views,
 count(distinct visiteur_hash) filter(where (visite_le at time zone 'Europe/Paris')::date>=(now() at time zone 'Europe/Paris')::date-greatest(1,least(90,p_days))+1) as period_visitors
 from visits
)
select to_jsonb(p)||jsonb_build_object('active',(select count(*) from public.meca_presence_site where chemin in ('/prestige','/prestige/','/prestige/index.html') and dernier_signal>=now()-interval '75 seconds'),'as_of',now()) from p;
$$;
revoke all on function public.meca_prestige_public_audience(integer) from public, anon, authenticated;
grant execute on function public.meca_prestige_public_audience(integer) to service_role;
