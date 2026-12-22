create or replace function public.meca_ads_no_overlap() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='confirmed' and new.placement<>'directory' then
 perform pg_advisory_xact_lock(hashtext('prestige-ad-slot:'||new.placement));
 if exists(select 1 from meca_prestige_ad_campaigns x where x.id<>new.id and x.status='confirmed' and x.placement=new.placement and x.start_on<=new.end_on and x.end_on>=new.start_on) then raise exception 'Emplacement déjà réservé sur cette période'; end if;
 end if;
 return new;
end $$;
