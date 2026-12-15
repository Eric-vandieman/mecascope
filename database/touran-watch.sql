begin;
create table if not exists mecascope_interne.touran_watch_state(
 id boolean primary key default true check(id),
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
insert into mecascope_interne.touran_watch_state(id) values(true) on conflict do nothing;
create table if not exists mecascope_interne.touran_watch_items(
 id uuid primary key default gen_random_uuid(),
 url text not null unique check(length(url) between 12 and 2000),
 title text not null check(length(title) between 1 and 200),
 location text not null check(length(location) between 1 and 150),
 distance_km integer check(distance_km between 0 and 15000),
 year integer not null check(year between 2010 and 2015),
 mileage integer not null check(mileage between 0 and 199999),
 price numeric(10,2) not null check(price>0 and price<=8500),
 seats integer check(seats=7),
 gearbox text check(gearbox='manuelle'),
 color text check(length(color)<=60),
 upholstery text check(upholstery in ('tissu','alcantara_sans_cuir','autre_sans_cuir')),
 phase_confirmed boolean not null default false,
 evidence text not null check(length(evidence) between 1 and 1000),
 quality text generated always as (case when seats=7 and gearbox='manuelle' and color is not null and upholstery is not null and phase_confirmed then 'confirmed' else 'review' end) stored,
 status text not null default 'new' check(status in ('new','seen','ignored')),
 detected_at timestamptz not null default now(),
 last_checked_at timestamptz not null default now(),
 notified_at timestamptz
);
create table if not exists mecascope_interne.touran_watch_runs(
 id uuid primary key default gen_random_uuid(),
 checked_at timestamptz not null default now(),
 added integer not null default 0,
 matches integer not null default 0,
 error text check(length(error)<=200)
);
alter table mecascope_interne.touran_watch_state enable row level security;
alter table mecascope_interne.touran_watch_items enable row level security;
alter table mecascope_interne.touran_watch_runs enable row level security;
revoke all on mecascope_interne.touran_watch_state,mecascope_interne.touran_watch_items,mecascope_interne.touran_watch_runs from public,anon,authenticated;
create or replace function public.meca_touran_watch_admin(p_action text,p_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege; end if;
 if p_action='toggle' then
  if p_status is null or p_status not in ('active','paused') then raise invalid_parameter_value;end if;
  update mecascope_interne.touran_watch_state set enabled=(p_status='active') where id=true;
 elsif p_action='status' then
  if p_id is null or p_status is null or p_status not in ('new','seen','ignored') then raise invalid_parameter_value; end if;
  update mecascope_interne.touran_watch_items set status=p_status where id=p_id;
  if not found then raise no_data_found;end if;
 elsif p_action is distinct from 'list' then raise invalid_parameter_value; end if;
 return jsonb_build_object(
 'enabled',(select enabled from mecascope_interne.touran_watch_state where id=true),
 'items',(select coalesce(jsonb_agg(to_jsonb(x) order by x.distance_km nulls last,x.detected_at desc),'[]'::jsonb) from (select * from mecascope_interne.touran_watch_items order by detected_at desc limit 200)x),
 'counts',(select jsonb_build_object('new',count(*) filter(where status='new'),'confirmed',count(*) filter(where status='new' and quality='confirmed'),'review',count(*) filter(where status='new' and quality='review')) from mecascope_interne.touran_watch_items),
 'runs',(select coalesce(jsonb_agg(to_jsonb(x) order by x.checked_at desc),'[]'::jsonb) from (select * from mecascope_interne.touran_watch_runs order by checked_at desc limit 20)x));
end $$;
revoke all on function public.meca_touran_watch_admin(text,uuid,text) from public,anon,authenticated;
grant execute on function public.meca_touran_watch_admin(text,uuid,text) to authenticated;
create or replace function mecascope_interne.record_touran_watch(p_items jsonb,p_error text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item record; saved record; canonical text; n integer:=0; m integer:=0; was_new boolean; 
begin
 perform pg_catalog.pg_advisory_xact_lock(710921511);
 if not exists(select 1 from mecascope_interne.touran_watch_state where id=true and enabled) then return jsonb_build_object('paused',true);end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>20 then raise invalid_parameter_value;end if;
 if p_error is null then
  for item in select * from jsonb_to_recordset(p_items) as x(url text,title text,location text,distance_km integer,year integer,mileage integer,price numeric,seats integer,gearbox text,color text,upholstery text,phase_confirmed boolean,evidence text) loop
   if item.url is null or length(item.url)>2000 or item.url !~* '^https://[a-z0-9][a-z0-9.-]+\.[a-z]{2,}/[^?#]+' or item.url ~* 'leboncoin|interencheres|agorastore|auction|encheres' or item.url ~ '[[:space:][:cntrl:]]' then continue;end if;
   if item.title is null or item.title !~* 'touran' or item.title ~* 'ench[eè]re|vendu|vendue' or item.location is null or item.location='' or item.evidence is null or item.evidence='' then continue;end if;
   if item.year is null or item.year not between 2010 and 2015 or item.mileage is null or item.mileage not between 0 and 199999 or item.price is null or item.price<=0 or item.price>8500 then continue;end if;
   if item.seats is not null and item.seats<>7 or item.gearbox is not null and item.gearbox<>'manuelle' or item.color is not null and item.color ~* 'blanc|white|weiss|bianco' or item.upholstery is not null and item.upholstery not in ('tissu','alcantara_sans_cuir','autre_sans_cuir') then continue;end if;
   if item.distance_km is not null and item.distance_km not between 0 and 15000 then continue;end if;
   canonical:=regexp_replace(item.url,'#.*$','');
   canonical:=regexp_replace(canonical,'[?&](utm_[^=&]+|fbclid|gclid)=[^&]*','','gi');
   canonical:=regexp_replace(canonical,'[?&]$','');
   if position('?' in canonical)=0 and canonical ~ '&' then canonical:=regexp_replace(canonical,'&','?');end if;
   was_new:=not exists(select 1 from mecascope_interne.touran_watch_items where url=canonical);
   insert into mecascope_interne.touran_watch_items(url,title,location,distance_km,year,mileage,price,seats,gearbox,color,upholstery,phase_confirmed,evidence)
   values(canonical,left(item.title,200),left(item.location,150),item.distance_km,item.year,item.mileage,item.price,item.seats,item.gearbox,nullif(left(trim(item.color),60),''),item.upholstery,coalesce(item.phase_confirmed,false),left(item.evidence,1000))
   on conflict(url) do update set title=excluded.title,location=excluded.location,distance_km=excluded.distance_km,year=excluded.year,mileage=excluded.mileage,price=excluded.price,seats=excluded.seats,gearbox=excluded.gearbox,color=excluded.color,upholstery=excluded.upholstery,phase_confirmed=excluded.phase_confirmed,evidence=excluded.evidence,last_checked_at=now()
   returning id,quality,status,notified_at,price into saved;
   if was_new then n:=n+1;end if;
   if saved.quality='confirmed' then
    m:=m+1;
    if saved.notified_at is null and saved.status<>'ignored' then
     perform public.meca_push_enqueue('touran-watch:'||saved.id::text,'prospection_nouvelle','web',saved.id,left('Touran · '||saved.price::text||' € · '||item.location,110),case when saved.price<=7500 then 'Veille véhicule : annonce conforme aux critères affichés. Disponibilité vendeur à confirmer.' else 'Veille véhicule : critères affichés conformes, négociation nécessaire pour atteindre 7 500 €.' end);
     if exists(select 1 from public.meca_admin_notifications where event_key='touran-watch:'||saved.id::text) then
      update mecascope_interne.touran_watch_items set notified_at=now() where id=saved.id;
     end if;
    end if;
   end if;
  end loop;
 end if;
 insert into mecascope_interne.touran_watch_runs(added,matches,error) values(n,m,left(p_error,200));
 return jsonb_build_object('added',n,'matches',m,'ok',p_error is null);
end $$;
revoke all on function mecascope_interne.record_touran_watch(jsonb,text) from public,anon,authenticated,service_role;
grant execute on function mecascope_interne.record_touran_watch(jsonb,text) to postgres;
commit;