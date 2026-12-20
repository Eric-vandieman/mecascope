-- Third privilege tier. Existing Black/Gold contracts are unchanged.
alter table public.meca_prestige_members drop constraint meca_prestige_members_privilege_tier_check;
alter table public.meca_prestige_members add constraint meca_prestige_members_privilege_tier_check check(privilege_tier in ('classic','black_founder','black','gold_founder','gold','vip_founder','vip'));
alter table public.meca_prestige_founders drop constraint meca_prestige_founders_tier_check;
alter table public.meca_prestige_founders add constraint meca_prestige_founders_tier_check check(tier in ('black_founder','gold_founder','vip_founder'));
alter table public.meca_prestige_monthly drop constraint meca_prestige_monthly_tier_check;
alter table public.meca_prestige_monthly add constraint meca_prestige_monthly_tier_check check(tier in ('black','black_founder','gold','gold_founder','vip','vip_founder'));
alter table public.meca_prestige_monthly drop constraint meca_prestige_monthly_amount_check;
alter table public.meca_prestige_monthly add constraint meca_prestige_monthly_amount_check check(amount in (4900,6900,9900,11900,39900,49900));
alter table public.meca_prestige_monthly add column covered_vehicle_ids uuid[] not null default '{}';
alter table public.meca_prestige_monthly add constraint meca_prestige_monthly_vip_coverage check((tier in ('vip','vip_founder') and cardinality(covered_vehicle_ids) between 1 and 3) or (tier not in ('vip','vip_founder') and cardinality(covered_vehicle_ids)=0));
create or replace function public.meca_prestige_reserve_founder() returns trigger language plpgsql set search_path='' as $$
declare n int; cap int;
begin
 if new.privilege_tier in ('black_founder','gold_founder','vip_founder') then
  perform pg_advisory_xact_lock(hashtext(new.privilege_tier));
  if not exists(select 1 from public.meca_prestige_founders where owner_id=new.user_id and tier=new.privilege_tier) then
   cap:=case when new.privilege_tier='black_founder' then 100 when new.privilege_tier='gold_founder' then 50 else 5 end;
   select coalesce(max(number),0)+1 into n from public.meca_prestige_founders where tier=new.privilege_tier;
   if n>cap then raise exception 'Founder quota full'; end if;
   insert into public.meca_prestige_founders(owner_id,tier,number) values(new.user_id,new.privilege_tier,n);
  end if;
 end if;
 return new;
end $$;

create or replace function public.meca_prestige_monthly_quote(p_uid uuid,p_tier text,p_amount int) returns jsonb language plpgsql security invoker set search_path='' as $$
declare m record; q record; f text; cap int; n int; price int; rid uuid;
begin
 if p_tier not in ('black','gold') or p_uid='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid then raise exception 'Carte invalide';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,0));
 select * into m from public.meca_prestige_members where user_id=p_uid for update;
 if not found or m.status<>'approved' or (m.privilege_tier<>'classic' and m.privilege_until>now()) then raise exception 'Membre non éligible';end if;
 select * into q from public.meca_prestige_monthly where owner_id=p_uid and status<>'ended';
 if found then
 if q.status<>'pending' or q.tier not in (p_tier,p_tier||'_founder') or q.amount<>p_amount then raise exception 'Abonnement existant à vérifier';end if;
 return jsonb_build_object('id',q.id,'amount',q.amount);
 end if;
 if exists(select 1 from public.meca_prestige_concierge where owner_id=p_uid and service_key='membership' and status<>'closed') then raise exception 'Demande de carte en cours';end if;
 f:=p_tier||'_founder';cap:=case when p_tier='black' then 100 else 50 end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(f));
 select coalesce(max(number),0)+1 into n from public.meca_prestige_founders where tier=f;
 if exists(select 1 from public.meca_prestige_founders where owner_id=p_uid and tier=f) or n<=cap then
 price:=case when p_tier='black' then 4900 else 9900 end;
 if price<>p_amount then raise exception 'Tarif actualisé';end if;
 insert into public.meca_prestige_founders(owner_id,tier,number) values(p_uid,f,n) on conflict(owner_id,tier) do nothing;
 else f:=p_tier;price:=case when p_tier='black' then 6900 else 11900 end;if price<>p_amount then raise exception 'Tarif actualisé';end if;end if;
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,status,details) values(p_uid,case when p_tier='black' then 'Adhésion Prestige BLACK' else 'Adhésion Prestige GOLD' end,'membership','Abonnement mensuel automatique · douze mois','contacted',jsonb_build_object('payment','mensuel','offer_tier',f,'monthly_amount',price)) returning id into rid;
 insert into public.meca_prestige_monthly(id,owner_id,tier,amount) values(rid,p_uid,f,price);
 return jsonb_build_object('id',rid,'amount',price);
end $$;

create or replace function public.meca_prestige_annual_quote(p_uid uuid,p_tier text,p_amount int)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m record; q record; f text; cap int; n int; price int; rid uuid;
begin
 if p_tier not in ('black','gold') or p_uid='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid then raise exception 'Carte invalide';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,0));
 select * into m from public.meca_prestige_members where user_id=p_uid for update;
 if not found or m.status<>'approved' or (m.privilege_tier<>'classic' and m.privilege_until>now()) then raise exception 'Membre non éligible';end if;
 if exists(select 1 from public.meca_prestige_monthly where owner_id=p_uid and status<>'ended') then raise exception 'Abonnement mensuel en cours';end if;
 select * into q from public.meca_prestige_concierge where owner_id=p_uid and service_key='membership' and status<>'closed' order by created_at desc limit 1;
 if found then
  if q.details->>'offer_tier' not in (p_tier,p_tier||'_founder') or q.details->>'offer_tier' is null or q.details->>'annual_amount' is distinct from p_amount::text then raise exception 'Demande de carte déjà en cours';end if;
  return jsonb_build_object('id',q.id,'amount',p_amount);
 end if;
 f:=p_tier||'_founder';cap:=case when p_tier='black' then 100 else 50 end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(f));
 select coalesce(max(number),0)+1 into n from public.meca_prestige_founders where tier=f;
 if exists(select 1 from public.meca_prestige_founders where owner_id=p_uid and tier=f) or n<=cap then
  price:=case when p_tier='black' then 49000 else 118800 end;
  if price<>p_amount then raise exception 'Tarif actualisé';end if;
  insert into public.meca_prestige_founders(owner_id,tier,number) values(p_uid,f,n) on conflict(owner_id,tier) do nothing;
 else
  f:=p_tier;price:=case when p_tier='black' then 69000 else 142800 end;
  if price<>p_amount then raise exception 'Tarif actualisé';end if;
 end if;
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,status,details) values(p_uid,case when p_tier='black' then 'Adhésion Prestige BLACK' else 'Adhésion Prestige GOLD' end,'membership','Adhésion annuelle directe','contacted',jsonb_build_object('payment','annuel','offer_tier',f,'annual_amount',price)) returning id into rid;
 insert into public.meca_prestige_work(id,stage,quote) values(rid,'client_wait',jsonb_build_object('payment_confirmed',true,'payment_amount',price,'client_description','Adhésion de douze mois, règlement annuel sans renouvellement automatique.'));
 return jsonb_build_object('id',rid,'amount',price);
end $$;
revoke all on function public.meca_prestige_annual_quote(uuid,text,int) from public,anon,authenticated;
grant execute on function public.meca_prestige_annual_quote(uuid,text,int) to service_role;


create function public.meca_prestige_vip_quote(p_uid uuid,p_amount int,p_vehicles uuid[]) returns jsonb language plpgsql security invoker set search_path='' as $$
declare m record; q record; f text; n int; price int; rid uuid; selected_count int;
begin
 if p_uid='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid then raise exception 'Carte invalide';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vip_founder'));
 select * into m from public.meca_prestige_members where user_id=p_uid for update;
 if not found or m.status<>'approved' or (m.privilege_tier<>'classic' and m.privilege_until>now()) then raise exception 'Membre non éligible';end if;
 if p_vehicles is null or cardinality(p_vehicles) not between 1 and 3 then raise exception 'Sélectionnez un à trois véhicules';end if;
 select count(*) into selected_count from public.meca_prestige_cars where owner_id=p_uid and id=any(p_vehicles) and status<>'withdrawn' and coalesce(details->>'market_origin','')<>'external';
 if selected_count<>cardinality(p_vehicles) then raise exception 'Véhicules invalides';end if;
 select * into q from public.meca_prestige_monthly where owner_id=p_uid and status<>'ended';
 if found then
 if q.status<>'pending' or q.tier not in ('vip','vip_founder') or q.amount<>p_amount or not (q.covered_vehicle_ids @> p_vehicles and p_vehicles @> q.covered_vehicle_ids) then raise exception 'Abonnement existant à vérifier';end if;
 return jsonb_build_object('id',q.id,'amount',q.amount);
 end if;
 if (select count(*) from public.meca_prestige_monthly where tier in ('vip','vip_founder') and (status<>'ended' or paid_until>now()))>=10 then raise exception 'Les dix places VIP sont réservées';end if;
 if exists(select 1 from public.meca_prestige_concierge where owner_id=p_uid and service_key='membership' and status<>'closed') then raise exception 'Demande de carte en cours';end if;
 select coalesce((select i from pg_catalog.generate_series(1,5) i where not exists(select 1 from public.meca_prestige_founders f2 where f2.tier='vip_founder' and f2.number=i) order by i limit 1),6) into n;
 if exists(select 1 from public.meca_prestige_founders where owner_id=p_uid and tier='vip_founder') or n<=5 then
 f:='vip_founder';price:=39900;
 if p_amount<>price then raise exception 'Tarif actualisé';end if;
 insert into public.meca_prestige_founders(owner_id,tier,number) values(p_uid,f,n) on conflict(owner_id,tier) do nothing;
 else f:='vip';price:=49900;if (select count(*) from public.meca_prestige_monthly where tier='vip' and (status<>'ended' or paid_until>now()))>=5 then raise exception 'Les cinq places VIP standard sont réservées';end if;if p_amount<>price then raise exception 'Tarif actualisé';end if;end if;
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,status,details) values(p_uid,'Adhésion Prestige VIP','membership','Abonnement VIP · douze mois · jusqu’à trois véhicules','contacted',jsonb_build_object('payment','mensuel','offer_tier',f,'monthly_amount',price)) returning id into rid;
 insert into public.meca_prestige_monthly(id,owner_id,tier,amount,covered_vehicle_ids) values(rid,p_uid,f,price,p_vehicles);
 return jsonb_build_object('id',rid,'amount',price);
end $$;
revoke all on function public.meca_prestige_vip_quote(uuid,int,uuid[]) from public,anon,authenticated;
grant execute on function public.meca_prestige_vip_quote(uuid,int,uuid[]) to service_role;
-- A failed/expired VIP Checkout with no subscription releases the place and any unpaid founder reservation.
create function public.meca_prestige_vip_expire(p_id uuid,p_attempt uuid,p_session text) returns void language plpgsql security invoker set search_path='' as $$
declare q record;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vip_founder'));
 select * into q from public.meca_prestige_monthly where id=p_id and attempt=p_attempt and stripe_session=p_session and tier in ('vip','vip_founder') and status='pending' and stripe_subscription is null for update;
 if not found then return;end if;
 update public.meca_prestige_monthly set status='ended' where id=q.id;
 update public.meca_prestige_concierge set status='closed' where id=q.id;
 if q.tier='vip_founder' and not exists(select 1 from public.meca_prestige_monthly where owner_id=q.owner_id and tier='vip_founder' and paid_until is not null) then
 delete from public.meca_prestige_founders where owner_id=q.owner_id and tier='vip_founder';
 end if;
end $$;
revoke all on function public.meca_prestige_vip_expire(uuid,uuid,text) from public,anon,authenticated;
grant delete on public.meca_prestige_founders to service_role;
grant execute on function public.meca_prestige_vip_expire(uuid,uuid,text) to service_role;

create or replace function public.meca_prestige_concierge_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.details->>'urgent'='yes' and new.service_key<>'membership' then
 perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'prestige_urgence','unitaire',new.id,'Prestige · URGENCE',case when new.pricing->>'discount'='100' then 'Demande urgente VIP · honoraires et urgence inclus.' else 'Demande urgente 24/7 · supplément fixe de 50 €.' end);
 else perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'prestige_concierge','unitaire',new.id,'Prestige · Conciergerie','Nouvelle demande de conciergerie ou carte Privilège.');end if;return new;
end $$;
