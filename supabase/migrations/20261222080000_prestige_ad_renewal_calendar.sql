alter table public.meca_prestige_ad_campaigns
 add column if not exists contact_email text,
 add column if not exists creative jsonb not null default '{}',
 add column if not exists previous_id uuid references public.meca_prestige_ad_campaigns(id),
 add column if not exists reminder_sent_at timestamptz,
 add column if not exists reminder_error text,
 add column if not exists renewal_declined_at timestamptz,
 add column if not exists archived_at timestamptz;
create unique index if not exists meca_ads_one_successor on public.meca_prestige_ad_campaigns(previous_id) where previous_id is not null;
create or replace function public.meca_ads_no_overlap() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='confirmed' then
 perform pg_advisory_xact_lock(hashtext('prestige-ad-slot:'||new.placement));
 if exists(select 1 from meca_prestige_ad_campaigns x where x.id<>new.id and x.status='confirmed' and x.placement=new.placement and x.start_on<=new.end_on and x.end_on>=new.start_on) then raise exception 'Emplacement déjà réservé sur cette période'; end if;
 end if;
 return new;
end $$;
revoke all on function public.meca_ads_no_overlap() from public,anon,authenticated;
create trigger meca_ads_no_overlap before insert or update of placement,start_on,end_on,status on public.meca_prestige_ad_campaigns for each row execute function public.meca_ads_no_overlap();