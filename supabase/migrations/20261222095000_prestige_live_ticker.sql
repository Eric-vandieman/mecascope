-- Private, append-only business event journal. No imported or simulated events.
create table public.meca_prestige_ticker_categories (kind text primary key, enabled boolean not null default true);
insert into public.meca_prestige_ticker_categories(kind) values ('member'),('founder'),('vehicle'),('garage'),('purchase'),('sale'),('member_sale'),('offmarket_sale'),('passport'),('research'),('parts'),('market'),('exclusive'),('partner'),('directory'),('champion'),('weekly_car');
create table public.meca_prestige_ticker_preferences (owner_id uuid primary key references public.meca_prestige_members(user_id) on delete cascade, allowed boolean not null default false);
create table public.meca_prestige_ticker_events (id bigint generated always as identity primary key, kind text not null references public.meca_prestige_ticker_categories(kind), source_key text not null, owner_id uuid, car_id uuid, created_at timestamptz not null default now(), hidden boolean not null default false, unique(kind,source_key));
create unique index meca_prestige_ticker_sale_unique on public.meca_prestige_ticker_events(source_key) where kind in ('sale','member_sale','offmarket_sale');
create index meca_prestige_ticker_events_recent on public.meca_prestige_ticker_events(created_at,id);
alter table public.meca_prestige_ticker_categories enable row level security;
alter table public.meca_prestige_ticker_preferences enable row level security;
alter table public.meca_prestige_ticker_events enable row level security;
revoke all on public.meca_prestige_ticker_categories, public.meca_prestige_ticker_preferences, public.meca_prestige_ticker_events from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_ticker_categories, public.meca_prestige_ticker_preferences, public.meca_prestige_ticker_events to service_role;
grant usage,select on sequence public.meca_prestige_ticker_events_id_seq to service_role;
create function public.meca_prestige_ticker_add(p_kind text,p_source text,p_owner uuid default null,p_car uuid default null) returns jsonb language sql set search_path='' as $$
 insert into public.meca_prestige_ticker_events(kind,source_key,owner_id,car_id) values(p_kind,p_source,p_owner,p_car) on conflict do nothing;
 select jsonb_build_object('ok',true);
$$;
revoke all on function public.meca_prestige_ticker_add(text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.meca_prestige_ticker_add(text,text,uuid,uuid) to service_role;
create function public.meca_prestige_ticker_capture() returns trigger language plpgsql set search_path='' as $$
declare n jsonb:=to_jsonb(new); o jsonb:='{}'; u uuid; c uuid; k text; begin
 if tg_op='UPDATE' then o:=to_jsonb(old); end if;
 if tg_table_name='meca_prestige_members' then
  if n->>'status'='approved' and coalesce(o->>'status','')<>'approved' then perform public.meca_prestige_ticker_add('member',n->>'user_id',(n->>'user_id')::uuid); end if;
  if n->>'status'='approved' and n->>'privilege_tier' in ('black_founder','gold_founder','vip_founder') and n->>'privilege_tier' is distinct from o->>'privilege_tier' then perform public.meca_prestige_ticker_add('founder',n->>'user_id',(n->>'user_id')::uuid); end if;
 elsif tg_table_name='meca_prestige_cars' then
  u:=(n->>'owner_id')::uuid; c:=(n->>'id')::uuid;
  if n->'details'->>'market_origin'='external' or n->>'ownership_ended_at' is not null or not exists(select 1 from public.meca_prestige_members where user_id=u and status='approved') then return new; end if;
  if n->>'ownership_verified_at' is not null and o->>'ownership_verified_at' is null then
   k:=case when exists(select 1 from public.meca_prestige_cars where owner_id=u and id<>c and ownership_verified_at is not null and ownership_ended_at is null) then 'garage' else 'vehicle' end;
   if not exists(select 1 from public.meca_prestige_ticker_events where car_id=c and kind in ('vehicle','garage')) then perform public.meca_prestige_ticker_add(k,c::text,u,c); end if;
  end if;
  if coalesce(n->'passport'->>'stars','0') ~ '^[1-5]$' and not (coalesce(o->'passport'->>'stars','0') ~ '^[1-5]$') then perform public.meca_prestige_ticker_add('passport',c::text,u,c); end if;
  if n->>'status'='published' and n->>'intent' in ('sale','considering') and (coalesce(o->>'status','')<>'published' or coalesce(o->>'intent','') not in ('sale','considering') or n->'details'->>'market_exclusive_verified_at' is distinct from o->'details'->>'market_exclusive_verified_at' or n->'details'->>'market_distribution' is distinct from o->'details'->>'market_distribution') then
   if n->'details'->>'market_distribution'='exclusive' then
    if n->'details'->>'market_exclusive_verified_at' is not null then perform public.meca_prestige_ticker_add('exclusive',c::text,u,c); end if;
   else perform public.meca_prestige_ticker_add('market',c::text,u,c); end if;
  end if;
 elsif tg_table_name='meca_prestige_ad_campaigns' then
  if n->>'status'='confirmed' and coalesce(o->>'status','')<>'confirmed' then perform public.meca_prestige_ticker_add('partner',coalesce(n->>'owner_id',n->>'company')); end if;
 elsif tg_table_name='meca_prestige_directory' then
  if n->>'status'='published' and n->>'verified_at' is not null and coalesce(o->>'status','')<>'published' then perform public.meca_prestige_ticker_add('directory',n->>'owner_id'); end if;
 elsif tg_table_name='meca_prestige_game_awards' then
  perform public.meca_prestige_ticker_add('champion',n->>'month',(n->>'owner_id')::uuid);
 end if;
 return new;
end; $$;
revoke all on function public.meca_prestige_ticker_capture() from public,anon,authenticated;
create trigger prestige_ticker_members after insert or update on public.meca_prestige_members for each row execute function public.meca_prestige_ticker_capture();
create trigger prestige_ticker_cars after insert or update on public.meca_prestige_cars for each row execute function public.meca_prestige_ticker_capture();
create trigger prestige_ticker_campaigns after insert or update on public.meca_prestige_ad_campaigns for each row execute function public.meca_prestige_ticker_capture();
create trigger prestige_ticker_directory after insert or update on public.meca_prestige_directory for each row execute function public.meca_prestige_ticker_capture();
create trigger prestige_ticker_awards after insert on public.meca_prestige_game_awards for each row execute function public.meca_prestige_ticker_capture();
-- Resolve pseudonyms only for members who have expressly opted in; never expose owner IDs or sources.
create function public.meca_prestige_ticker_snapshot() returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'created_at',e.created_at,'pseudo',case when p.allowed and m.status='approved' then m.pseudo end,'brand',case when p.allowed and m.status='approved' and c.owner_id=e.owner_id and c.ownership_ended_at is null and e.kind not in ('exclusive','offmarket_sale','member_sale','sale','purchase') then c.details->>'brand' end,'model',case when p.allowed and m.status='approved' and c.owner_id=e.owner_id and c.ownership_ended_at is null and e.kind not in ('exclusive','offmarket_sale','member_sale','sale','purchase') then c.details->>'model' end) order by e.id),'[]'::jsonb)
 from public.meca_prestige_ticker_events e join public.meca_prestige_ticker_categories k on k.kind=e.kind left join public.meca_prestige_members m on m.user_id=e.owner_id left join public.meca_prestige_ticker_preferences p on p.owner_id=e.owner_id left join public.meca_prestige_cars c on c.id=e.car_id where k.enabled and not e.hidden and (e.owner_id is null or m.status='approved');
$$;
revoke all on function public.meca_prestige_ticker_snapshot() from public,anon,authenticated;
grant execute on function public.meca_prestige_ticker_snapshot() to service_role;
-- Finalize the real weekly vote; no demo ballots, tie announcements or open rounds.
create function public.meca_prestige_ticker_weekly() returns jsonb language plpgsql set search_path='' as $$
declare local_time timestamp:=now() at time zone 'Europe/Paris'; w date; winner uuid; owner uuid; begin
 w:=local_time::date-extract(dow from local_time)::int;
 w:=w-7;
 -- A round is fully closed at Sunday 18:00 Paris. Prior to that use the preceding completed round.
 if extract(dow from local_time)=0 and local_time::time<'18:00' then w:=w-7; end if;
 if w<date '2026-12-27' then return jsonb_build_object('ok',true); end if;
 with rankings as (select c.id,c.owner_id,count(*) votes from public.meca_prestige_ballots b join public.meca_prestige_members voter on voter.user_id=b.owner_id and voter.status='approved' join public.meca_prestige_cars c on c.id::text=b.choice and c.status='published' and c.ownership_ended_at is null and c.intent<>'sale' join public.meca_prestige_members m on m.user_id=c.owner_id and m.status='approved' where b.week=w and b.kind='collection' and coalesce(c.details->>'market_origin','')<>'external' group by c.id,c.owner_id), top_votes as (select max(votes) v from rankings) select id,owner_id into winner,owner from rankings,top_votes where votes=v and (select count(*) from rankings where votes=v)=1;
 if winner is not null then perform public.meca_prestige_ticker_add('weekly_car',w::text,owner,winner); end if;
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.meca_prestige_ticker_weekly() from public,anon,authenticated;
grant execute on function public.meca_prestige_ticker_weekly() to service_role;
