-- Private stock, independent of public requests, billing and legacy web search.
create schema meca_vehicle_stock;
revoke all on schema meca_vehicle_stock from public, anon, authenticated;
set local search_path = meca_vehicle_stock, pg_catalog;
create table vehicle_dealers (
 id uuid primary key default gen_random_uuid(), name text not null, brand text not null,
 city text not null, region text, department text, postal_code text, lat double precision, lon double precision,
 website text not null, unique(name,city),
 check (website ~ '^https://[^[:space:]@]+$'), check (postal_code is null or postal_code ~ '^[0-9]{5}$'),
 check ((lat is null)=(lon is null)), check (lat between -90 and 90 and lon between -180 and 180)
);
create table vehicle_sources (
 id uuid primary key default gen_random_uuid(), dealer_id uuid not null references vehicle_dealers(id),
 catalog_url text not null unique check(catalog_url ~ '^https://[^[:space:]@]+$'),
 identified integer check(identified>=0), checked_at timestamptz, reason text,
 created_at timestamptz not null default now(), created_by uuid,
 authorized_url text, authorized_basis text, allow_photo boolean not null default false,
 last_sync timestamptz, last_error text, request_id bigint unique, queued_at timestamptz,
 check ((authorized_url is null and authorized_basis is null) or
 (authorized_url is not null and authorized_basis is not null and authorized_url ~ '^https://[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/[^[:space:]@#]+$'
  and length(authorized_basis) between 10 and 800))
);
create table vehicle_listings (
 id uuid primary key default gen_random_uuid(), source_id uuid not null references vehicle_sources(id),
 external_id text not null, identity_key text not null, url text not null check(url ~ '^https://[^[:space:]@]+$'),
 photo_url text check(photo_url ~ '^https://[^[:space:]@]+$'), make text not null, model text not null,
 trim text, year integer check(year between 1886 and 2100), mileage integer check(mileage between 0 and 9000000),
 price numeric(12,2) check(price between 0 and 10000000), engine text, fuel text, transmission text,
 power_kw integer check(power_kw between 1 and 2000), listed_at date, checked_at timestamptz not null default now(),
 status text not null default 'available' check(status in ('available','review','removed')), missed integer not null default 0,
 unique(source_id,external_id)
);
create index vehicle_identity_idx on vehicle_listings(identity_key);
create index vehicle_sort_idx on vehicle_listings(status,checked_at desc);
create table vehicle_sync_logs (
 id bigint generated always as identity primary key, source_id uuid references vehicle_sources(id),
 requested_by uuid, trigger text not null check(trigger in ('manual','daily')), started_at timestamptz not null default now(),
 completed_at timestamptz, request_id bigint unique, status text not null, added integer not null default 0, errors integer not null default 0
);
create index vehicle_sync_latest_idx on vehicle_sync_logs(started_at desc);
create table vehicle_favorites (
 actor uuid not null, identity_key text not null, added_at timestamptz not null default now(), primary key(actor,identity_key)
);
create table vehicle_client_matches (
 dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete cascade,
 identity_key text not null, listing_id uuid not null references vehicle_listings(id),
 actor uuid not null, added_at timestamptz not null default now(), primary key(dossier_id,identity_key)
);
do $$declare t text; begin
 foreach t in array array['vehicle_dealers','vehicle_sources','vehicle_listings','vehicle_sync_logs','vehicle_favorites','vehicle_client_matches'] loop
  execute format('alter table meca_vehicle_stock.%I enable row level security',t);
  execute format('revoke all on meca_vehicle_stock.%I from public, anon, authenticated',t);
 end loop;
end$$;

create function queue_sync(v_trigger text, v_actor uuid default null) returns integer
language plpgsql set search_path = meca_vehicle_stock,pg_catalog as $$
declare s record; n int:=0; q bigint;
begin
 -- Cron fires at two UTC hours; only one is 06:00 in Paris, including DST changes.
 if v_trigger='daily' then
  if extract(hour from now() at time zone 'Europe/Paris')<>6 then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('meca_vehicle_stock_daily')) then return 0; end if;
 end if;
 for s in select id,authorized_url from vehicle_sources where authorized_url is not null and request_id is null
  and (queued_at is null or queued_at<now()-interval '10 minutes')
  and (v_trigger<>'daily' or not exists(select 1 from vehicle_sync_logs v where v.source_id=vehicle_sources.id
   and v.trigger='daily' and v.started_at>=date_trunc('day',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'))
  order by coalesce(queued_at,'-infinity') limit 10 for update skip locked
 loop
  q:=net.http_get(url:=s.authorized_url,headers:=jsonb_build_object('Accept','application/json'),timeout_milliseconds:=8000);
  update vehicle_sources set request_id=q,queued_at=now() where id=s.id;
  insert into vehicle_sync_logs(source_id,requested_by,trigger,request_id,status) values(s.id,v_actor,v_trigger,q,'queued');
  n:=n+1;
 end loop;
 if n=0 and (v_trigger='manual' or not exists(select 1 from vehicle_sync_logs v where v.trigger='daily'
  and v.started_at>=date_trunc('day',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')) then
  insert into vehicle_sync_logs(requested_by,trigger,completed_at,status) values(v_actor,v_trigger,now(),'skipped');
 end if;
 return n;
end$$;

-- An authorized endpoint must supply a complete stock snapshot for this single
-- dealer's exact catalog URL. Malformed/partial/error responses never count as removals.
create function apply_snapshot(v_source uuid, payload jsonb) returns integer
language plpgsql set search_path=meca_vehicle_stock,pg_catalog as $$
declare s vehicle_sources%rowtype; a jsonb; x jsonb; stamp timestamptz:=clock_timestamp(); k text; vin text; u text;
 before_keys text[]; added int:=0;
begin
 select * into strict s from vehicle_sources where id=v_source and authorized_url is not null for update;
 a:=payload->'vehicles';
 if payload->'complete' is distinct from 'true'::jsonb or payload->>'catalog_url' is distinct from s.catalog_url
 or jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a)>1000
 or payload->'count' is distinct from to_jsonb(jsonb_array_length(a))
 or (select count(distinct value->>'id') from jsonb_array_elements(a))<>jsonb_array_length(a)
 then raise check_violation; end if;
 select coalesce(array_agg(distinct identity_key),'{}') into before_keys from vehicle_listings where source_id=v_source;
 for x in select value from jsonb_array_elements(a) loop
  u:=x->>'url';
  if length(coalesce(x->>'id','')) not between 1 and 180 or length(coalesce(x->>'make','')) not between 1 and 100
   or length(coalesce(x->>'model','')) not between 1 and 140 or length(coalesce(u,''))>1000
   or coalesce(u,'') !~ '^https://[^[:space:]@]+$' then raise check_violation; end if;
  -- Same VIN or exact original URL, never probabilistic merging on model/price.
  vin:=upper(regexp_replace(coalesce(x->>'vin',''),'[[:space:]]','','g'));
  k:=case when vin ~ '^[A-HJ-NPR-Z0-9]{17}$' then 'vin:'||encode(extensions.digest(vin,'sha256'),'hex')
          else 'url:'||encode(extensions.digest(split_part(u,'#',1),'sha256'),'hex') end;
  -- If an exact dealer ID supplies no VIN on a later refresh, keep the prior VIN key.
  if k like 'url:%' then
   k:=coalesce((select identity_key from vehicle_listings where source_id=v_source and external_id=x->>'id'
              and identity_key like 'vin:%'),k);
  end if;
  if not k=any(before_keys) and not exists(select 1 from vehicle_listings where identity_key=k) then added:=added+1;end if;
  insert into vehicle_listings(source_id,external_id,identity_key,url,photo_url,make,model,trim,year,mileage,price,
    engine,fuel,transmission,power_kw,listed_at,checked_at)
  values(v_source,x->>'id',k,u,
    case when s.allow_photo and length(x->>'photo_url')<=1000 and x->>'photo_url' ~ '^https://[^[:space:]@]+$' then x->>'photo_url' end,
    x->>'make',x->>'model',left(x->>'trim',180),(x->>'year')::int,(x->>'mileage')::int,(x->>'price')::numeric,
    left(x->>'engine',180),left(x->>'fuel',60),left(x->>'transmission',60),(x->>'power_kw')::int,(x->>'listed_at')::date,stamp)
  on conflict(source_id,external_id) do update set identity_key=excluded.identity_key,url=excluded.url,
    photo_url=excluded.photo_url,make=excluded.make,model=excluded.model,trim=excluded.trim,year=excluded.year,
    mileage=excluded.mileage,price=excluded.price,engine=excluded.engine,fuel=excluded.fuel,
    transmission=excluded.transmission,power_kw=excluded.power_kw,listed_at=excluded.listed_at,
    checked_at=excluded.checked_at,status='available',missed=0;
 end loop;
 update vehicle_listings set missed=missed+1,status=case when missed>=1 then 'removed' else 'review' end
  where source_id=v_source and checked_at<stamp and status<>'removed';
 update vehicle_sources set identified=jsonb_array_length(a),checked_at=stamp,last_sync=stamp,last_error=null where id=v_source;
 return added;
end$$;

create function finish_sync() returns integer language plpgsql set search_path=meca_vehicle_stock,pg_catalog as $$
declare s record; r record; n int:=0; new_count int; failure text;
begin
 if not pg_try_advisory_xact_lock(hashtext('meca_vehicle_stock_finalize')) then return 0;end if;
 for s in select id,request_id,queued_at from vehicle_sources where request_id is not null order by queued_at limit 10 for update skip locked loop
  select status_code,content,timed_out into r from net._http_response where id=s.request_id;
  if not found and s.queued_at>now()-interval '15 minutes' then continue; end if;
  failure:=null; new_count:=0;
  if r.status_code is distinct from 200 or coalesce(r.timed_out,false) or coalesce(octet_length(r.content),0) not between 2 and 2000000 then
   failure:='Flux indisponible ou réponse non exploitable. Aucun retrait déduit.';
  else
   begin
    new_count:=apply_snapshot(s.id,r.content::jsonb);
   exception when data_exception or integrity_constraint_violation or no_data_found then
    failure:='Instantané incomplet ou non conforme. Aucun retrait déduit.';
   end;
  end if;
  if failure is not null then
   update vehicle_listings set status='review' where source_id=s.id and status='available';
  end if;
  update vehicle_sources set request_id=null,last_error=failure where id=s.id;
  update vehicle_sync_logs set completed_at=now(),status=case when failure is null then 'success' else 'error' end,added=new_count,errors=(failure is not null)::int
   where request_id=s.request_id;
  n:=n+1;
 end loop;
 return n;
end$$;

create function overview() returns jsonb language sql stable set search_path=meca_vehicle_stock,pg_catalog as $$
 select jsonb_build_object(
 'stats',jsonb_build_object(
  'dealers',(select count(*) from vehicle_dealers),
  'connected',(select count(distinct dealer_id) from vehicle_sources where authorized_url is not null),
  'active',(select count(distinct identity_key) from vehicle_listings where status='available'),
  'added',(select coalesce(sum(x.added),0) from vehicle_sync_logs x where x.status='success' and x.started_at>=
    (select max(started_at) from vehicle_sync_logs where status='success')),
  'last_sync',(select max(last_sync) from vehicle_sources),
  'errors',(select count(*) from vehicle_sources where last_error is not null)),
 'sources',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'dealer_id',d.id,'name',d.name,'brand',d.brand,'city',d.city,
   'region',d.region,'department',d.department,'postal_code',d.postal_code,'website',d.website,'catalog_url',s.catalog_url,
   'identified',s.identified,'imported',c.imported,'unique_imported',c.unique_imported,'checked_at',s.checked_at,'last_sync',s.last_sync,
   'status',case when s.last_error is not null then 'error' when s.authorized_url is not null then 'connected' else 'identified' end,
   'reason',coalesce(s.last_error,s.reason)) order by d.name,s.catalog_url)
 from vehicle_sources s join vehicle_dealers d on d.id=s.dealer_id
 cross join lateral (select count(*) imported,count(distinct identity_key) unique_imported from vehicle_listings where source_id=s.id) c),'[]'),
 'logs',coalesce((select jsonb_agg(to_jsonb(l) order by l.started_at desc,l.id desc) from
  (select l.id,l.started_at,l.completed_at,l.trigger,l.status,l.added,l.errors,d.name as source
   from vehicle_sync_logs l left join vehicle_sources s on s.id=l.source_id left join vehicle_dealers d on d.id=s.dealer_id
   order by l.started_at desc,l.id desc limit 25) l),'[]'))
$$;

create function search(f jsonb, v_actor uuid) returns jsonb language sql stable set search_path=meca_vehicle_stock,pg_catalog as $$
 with params as (select greatest(1,least(10000,coalesce(nullif(f->>'page','')::int,1))) pg,
  coalesce(nullif(f->>'sort',''),'checked_desc') sort,
  nullif(f->>'postal_code','') postal,
  nullif(f->>'radius','')::int radius, nullif(f->>'lat','')::double precision lat, nullif(f->>'lon','')::double precision lon),
 eligible as (
  select l.id,l.make,l.model,l.trim,l.year,l.mileage,l.price,l.engine,l.fuel,l.transmission,l.power_kw,
   d.id as dealer_id,d.name as dealer_name,d.city,d.department,l.url,case when s.allow_photo then l.photo_url end as photo_url,
   l.checked_at,l.status,(fav.actor is not null) favorite,round(k.km::numeric,1) distance_km,l.identity_key,l.listed_at
  from vehicle_listings l join vehicle_sources s on s.id=l.source_id join vehicle_dealers d on d.id=s.dealer_id
  left join vehicle_favorites fav on fav.identity_key=l.identity_key and fav.actor=v_actor
  cross join params p cross join lateral (select case when p.lat is not null and d.lat is not null then
   6371*2*asin(sqrt(least(1,power(sin(radians(d.lat-p.lat)/2),2)+cos(radians(d.lat))*cos(radians(p.lat))*power(sin(radians(d.lon-p.lon)/2),2))))
   end as km) k
  where strpos(lower(l.make),lower(left(coalesce(f->>'make',''),100)))>0
   and strpos(lower(l.model),lower(left(coalesce(f->>'model',''),140)))>0
   and strpos(lower(coalesce(l.trim,'')),lower(left(coalesce(f->>'trim',''),180)))>0
   and strpos(lower(coalesce(l.engine,'')),lower(left(coalesce(f->>'engine',''),180)))>0
   and (nullif(f->>'fuel','') is null or lower(l.fuel)=lower(f->>'fuel'))
   and (nullif(f->>'transmission','') is null or lower(l.transmission)=lower(f->>'transmission'))
   and (nullif(f->>'year_min','') is null or l.year>=(f->>'year_min')::int)
   and (nullif(f->>'year_max','') is null or l.year<=(f->>'year_max')::int)
   and (nullif(f->>'price_min','') is null or l.price>=(f->>'price_min')::numeric)
   and (nullif(f->>'price_max','') is null or l.price<=(f->>'price_max')::numeric)
   and (nullif(f->>'mileage_max','') is null or l.mileage<=(f->>'mileage_max')::int)
   and (nullif(f->>'power_min','') is null or l.power_kw>=(f->>'power_min')::int)
   and (nullif(f->>'status','') is null or l.status=f->>'status')
   and (nullif(f->>'dealer_id','') is null or d.id=(f->>'dealer_id')::uuid)
   and (nullif(f->>'source_id','') is null or s.id=(f->>'source_id')::uuid)
   and (nullif(f->>'department','') is null or upper(d.department)=upper(f->>'department'))
   and (nullif(f->>'region','') is null or lower(d.region)=lower(f->>'region'))
   and (not coalesce((f->>'favorite')::boolean,false) or fav.actor is not null)
   and ((p.radius is not null and k.km<=p.radius and p.radius in (50,100,200,500))
     or (p.radius is null and (p.postal is null or d.postal_code=p.postal)))
 ), uniq as (
  select distinct on(identity_key) * from eligible order by identity_key,
   case status when 'available' then 0 when 'review' then 1 else 2 end,checked_at desc,id
 ), ranked as (
  select u.*,row_number() over(order by
   case when p.sort='price_asc' then price end asc nulls last,
   case when p.sort='price_desc' then price end desc nulls last,
   case when p.sort='mileage_asc' then mileage end asc nulls last,
   case when p.sort='mileage_desc' then mileage end desc nulls last,
   case when p.sort='year_asc' then year end asc nulls last,
   case when p.sort='year_desc' then year end desc nulls last,
   case when p.sort='listed_desc' then listed_at end desc nulls last,checked_at desc,id) n
   from uniq u cross join params p
 )
 select jsonb_build_object('page',p.pg,'page_size',24,'total',(select count(*) from uniq),
 'rows',coalesce((select jsonb_agg(to_jsonb(r)-'identity_key'-'n' order by r.n) from ranked r
    where r.n between (p.pg-1)*24+1 and p.pg*24),'[]'))
 from params p
$$;

create function public.meca_admin_vehicle_stock(a text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=meca_vehicle_stock,pg_catalog as $$
declare v_actor uuid:=auth.uid(); d uuid; id_ uuid; k text; v jsonb; q text;
begin
 if v_actor is null or not public.meca_push_is_admin() then raise insufficient_privilege using message='Administration réservée';end if;
 if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>8000 then raise check_violation;end if;
 if a='authorize' then return '{"ok":true}'::jsonb;
 elsif a='overview' then return overview();
 elsif a='search' then return search(p,v_actor);
 elsif a='sync' then return jsonb_build_object('queued',queue_sync('manual',v_actor));
 elsif a='source_add' then
  if length(trim(coalesce(p->>'name',''))) not between 2 and 180
  or length(trim(coalesce(p->>'city',''))) not between 2 and 120
  or length(trim(coalesce(p->>'brand',''))) not between 1 and 120
  or length(coalesce(p->>'website','')) not between 10 and 800
  or length(coalesce(p->>'catalog_url','')) not between 10 and 1000 then raise check_violation;end if;
  insert into vehicle_dealers(name,brand,city,region,department,postal_code,lat,lon,website)
  values(trim(p->>'name'),trim(p->>'brand'),trim(p->>'city'),left(nullif(trim(p->>'region'),''),100),
    left(nullif(trim(p->>'department'),''),3),nullif(p->>'postal_code',''),(p->>'lat')::double precision,(p->>'lon')::double precision,p->>'website')
   on conflict(name,city) do nothing returning id into d;
  if d is null then select id into d from vehicle_dealers where name=trim(p->>'name') and city=trim(p->>'city'); end if;
  insert into vehicle_sources(dealer_id,catalog_url,reason,created_by)
   values(d,p->>'catalog_url','Source signalée manuellement. Aucun accès d’import autorisé.',v_actor)
   returning id into id_;
  return jsonb_build_object('id',id_);
 elsif a='dossiers' then
  q:=lower(left(coalesce(p->>'query',''),120));
  select coalesce(jsonb_agg(to_jsonb(x)),'[]') into v from
   (select id,reference, concat_ws(' · ',contact,nullif(concat_ws(' ',details->>'brand',details->>'model'),'')) as label
    from public.meca_demandes_unitaires
    where supprime_admin_le is null and details->>'_meca_intake_kind'='vehicle'
     and strpos(lower(concat_ws(' ',reference,contact,details->>'brand',details->>'model')),q)>0
    order by cree_le desc,id limit 20) x;
  return v;
 elsif a='matches' then
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'url',l.url,'make',l.make,'model',l.model,'trim',l.trim,
    'price',l.price,'status',l.status,'checked_at',l.checked_at,'dealer_name',g.name,'added_at',m.added_at)
    order by m.added_at desc),'[]') into v
  from vehicle_client_matches m join vehicle_listings l on l.id=m.listing_id
  join vehicle_sources s on s.id=l.source_id join vehicle_dealers g on g.id=s.dealer_id
  join public.meca_demandes_unitaires dd on dd.id=m.dossier_id and dd.supprime_admin_le is null
  where m.dossier_id=(p->>'dossier_id')::uuid;
  return v;
 elsif a in ('favorite','match') then
  id_:=(p->>'id')::uuid;
  select identity_key into strict k from vehicle_listings where id=id_;
  if a='favorite' then
   if coalesce((p->>'enabled')::boolean,false) then
    insert into vehicle_favorites(actor,identity_key) values(v_actor,k) on conflict do nothing;
   else delete from vehicle_favorites f where f.actor=v_actor and f.identity_key=k;end if;
  else
   d:=(p->>'dossier_id')::uuid;
   if not exists(select 1 from public.meca_demandes_unitaires where id=d and supprime_admin_le is null and details->>'_meca_intake_kind'='vehicle')
    then raise no_data_found; end if;
   insert into vehicle_client_matches(dossier_id,identity_key,listing_id,actor) values(d,k,id_,v_actor)
    on conflict(dossier_id,identity_key) do nothing;
  end if;
  return jsonb_build_object('ok',true);
 else raise check_violation;end if;
end$$;
revoke all on function public.meca_admin_vehicle_stock(text,jsonb) from public,anon,authenticated;
grant execute on function public.meca_admin_vehicle_stock(text,jsonb) to authenticated;
revoke all on all functions in schema meca_vehicle_stock from public,anon,authenticated;

select cron.schedule('meca-vehicle-stock-paris','*/5 4,5 * * *','select meca_vehicle_stock.queue_sync(''daily'')');
select cron.schedule('meca-vehicle-stock-finalize','*/5 * * * *','select meca_vehicle_stock.finish_sync()');

-- Publicly visible per-dealer catalogue counters only. No listing content or photos are copied.
with pilot(slug,nom,ville,region,dep,cp,lat,lon,observed) as (values
 ('le-mans','Renault Le Mans – GEMY','Le Mans','Pays de la Loire','72','72100',47.9819,0.1957,340),
 ('rennes','Renault Rennes','Rennes','Bretagne','35','35700',48.1159,-1.6884,402),
 ('toulouse-montaudran','Renault Toulouse Montaudran – Edenauto','Toulouse','Occitanie','31','31400',43.6007,1.4328,254),
 ('bordeaux-bruges','Renault Bordeaux Bruges – RRG','Bruges','Nouvelle-Aquitaine','33','33520',44.8893,-0.6029,170),
 ('strasbourg','Renault Strasbourg','Illkirch-Graffenstaden','Grand Est','67','67400',48.5220,7.7302,140),
 ('dijon','Renault Dijon','Dijon','Bourgogne-Franche-Comté','21','21000',47.3319,5.0322,342),
 ('rouen','Renault Rouen','Rouen','Normandie','76','76000',49.4412,1.0912,285),
 ('lille-faches','Renault Lille Faches – GGP','Faches-Thumesnil','Hauts-de-France','59','59155',50.5956,3.0714,204),
 ('lyon-nord','Renault Lyon Nord – RRG','Lyon','Auvergne-Rhône-Alpes','69','69009',45.7580,4.8351,261),
 ('marseille','Renault Marseille – RRG','Marseille','Provence-Alpes-Côte d’Azur','13','13008',43.2803,5.3806,205)
), new_dealers as (
 insert into vehicle_dealers(name,brand,city,region,department,postal_code,lat,lon,website)
 select nom,'Renault',ville,region,dep,cp,lat,lon,'https://concessionnaire.renault.fr/'||slug||'.html' from pilot
 returning id,name
)
insert into vehicle_sources(dealer_id,catalog_url,identified,checked_at,reason)
select d.id,'https://fr.renew.auto/achat-vehicules-occasions.html?dwsShortName='||p.slug,p.observed,
 '2026-12-11 21:22:00+00'::timestamptz,
 'Catalogue occasion Renew filtré par concession ; compteur affiché, non dédoublonné. Aucun flux ouvert et autorisé vérifié. CGU Renew (§4, §5, §9) : consultation manuelle seulement sans accord.'
from pilot p join new_dealers d on d.name=p.nom;
