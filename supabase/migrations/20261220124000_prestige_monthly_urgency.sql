create table public.meca_prestige_monthly (
 id uuid primary key references public.meca_prestige_concierge(id) on delete restrict,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete restrict,
 tier text not null check(tier in ('black','black_founder','gold','gold_founder')),
 amount integer not null check(amount in (4900,6900,9900,11900)),
 status text not null default 'pending' check(status in ('pending','active','past_due','ended','review')),
 attempt uuid not null default gen_random_uuid(),
 attempted_at timestamptz not null default now(),
 stripe_session text unique, stripe_subscription text unique,
 term_end timestamptz, paid_until timestamptz, created_at timestamptz not null default now()
);
create unique index meca_prestige_monthly_one_open on public.meca_prestige_monthly(owner_id) where status<>'ended';
create table public.meca_prestige_monthly_invoices (
 id text primary key check(id like 'in_%'),
 membership_id uuid not null references public.meca_prestige_monthly(id) on delete restrict,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete restrict,
 amount integer not null, period_end timestamptz not null,
 paid_at timestamptz not null, status text not null default 'paid' check(status in ('paid','review'))
);
alter table public.meca_prestige_monthly enable row level security;
alter table public.meca_prestige_monthly_invoices enable row level security;
revoke all on public.meca_prestige_monthly,public.meca_prestige_monthly_invoices from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_monthly,public.meca_prestige_monthly_invoices to service_role;
create function public.meca_prestige_monthly_quote(p_uid uuid,p_tier text,p_amount int) returns jsonb language plpgsql security invoker set search_path='' as $$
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
 f:=p_tier||'_founder';cap:=case when p_tier='black' then 100 else 20 end;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(f));
 select coalesce(max(number),0)+1 into n from public.meca_prestige_founders where tier=f;
 if exists(select 1 from public.meca_prestige_founders where owner_id=p_uid and tier=f) or n<=cap then
 price:=case when p_tier='black' then 4900 else 9900 end;
 if price<>p_amount then raise exception 'Tarif actualisé';end if;
 insert into public.meca_prestige_founders(owner_id,tier,number) values(p_uid,f,n) on conflict(owner_id,tier) do nothing;
 else f:=p_tier;price:=case when p_tier='black' then 6900 else 11900 end;if price<>p_amount then raise exception 'Tarif actualisé';end if;end if;
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,status,details) values(p_uid,case when p_tier='black' then 'Adhésion Prestige BLACK' else 'Adhésion Prestige GOLD VIP' end,'membership','Abonnement mensuel automatique · douze mois','contacted',jsonb_build_object('payment','mensuel','offer_tier',f,'monthly_amount',price)) returning id into rid;
 insert into public.meca_prestige_monthly(id,owner_id,tier,amount) values(rid,p_uid,f,price);
 return jsonb_build_object('id',rid,'amount',price);
end $$;
create function public.meca_prestige_monthly_paid(p_id uuid,p_subscription text,p_invoice text,p_amount int,p_period_end timestamptz,p_paid_at timestamptz) returns void language plpgsql security invoker set search_path='' as $$
declare s record; until_at timestamptz; inserted text;
begin
 select * into s from public.meca_prestige_monthly where id=p_id for update;
 if not found or s.stripe_subscription is distinct from p_subscription or s.amount<>p_amount or s.term_end is null or p_period_end>s.term_end+interval '1 minute' then raise exception 'Invoice mismatch';end if;
 insert into public.meca_prestige_monthly_invoices(id,membership_id,owner_id,amount,period_end,paid_at) values(p_invoice,s.id,s.owner_id,p_amount,p_period_end,p_paid_at) on conflict(id) do nothing returning id into inserted;
 if inserted is null then return;end if;
 if s.status='review' then return;end if;
 until_at:=least(s.term_end,greatest(coalesce(s.paid_until,p_period_end),p_period_end));
 update public.meca_prestige_monthly set paid_until=until_at,status=case when status='ended' then 'ended' else 'active' end where id=s.id;
 update public.meca_prestige_members set privilege_tier=s.tier,privilege_until=until_at where user_id=s.owner_id and status='approved' and (privilege_tier='classic' or privilege_until<=now() or (privilege_tier=s.tier and privilege_until<=until_at));
 begin perform public.meca_push_enqueue('prestige-monthly:'||p_invoice,'prestige_paiement','unitaire',s.id,'Prestige · Abonnement','Mensualité confirmée par Stripe.');perform public.meca_prestige_member_push(s.owner_id,'paiement',p_invoice);exception when others then null;end;
end $$;
create function public.meca_prestige_monthly_risk(p_id uuid,p_invoice text) returns void language plpgsql security invoker set search_path='' as $$
declare s record;
begin
 select * into s from public.meca_prestige_monthly where id=p_id for update;if not found then return;end if;
 update public.meca_prestige_monthly_invoices set status='review' where id=p_invoice and membership_id=s.id;
 update public.meca_prestige_monthly set status='review' where id=s.id;
 update public.meca_prestige_members set privilege_tier='classic',privilege_until=null where user_id=s.owner_id and privilege_tier=s.tier and privilege_until=s.paid_until;
 begin perform public.meca_push_enqueue('prestige-monthly-risk:'||p_invoice,'prestige_paiement','unitaire',s.id,'Prestige · Paiement à vérifier','Remboursement, litige ou signalement de paiement. Vérifier Stripe.');exception when others then null;end;
end $$;
revoke all on function public.meca_prestige_monthly_quote(uuid,text,int),public.meca_prestige_monthly_paid(uuid,text,text,int,timestamptz,timestamptz),public.meca_prestige_monthly_risk(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_prestige_monthly_quote(uuid,text,int),public.meca_prestige_monthly_paid(uuid,text,text,int,timestamptz,timestamptz),public.meca_prestige_monthly_risk(uuid,text) to service_role;
create or replace function public.meca_prestige_concierge_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.details->>'urgent'='yes' and new.service_key<>'membership' then
 perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'prestige_urgence','unitaire',new.id,'Prestige · URGENCE','Demande urgente 24/7 · supplément fixe de 50 €.');
 else perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'prestige_concierge','unitaire',new.id,'Prestige · Conciergerie','Nouvelle demande de conciergerie ou carte Privilège.');end if;return new;
end $$;
create or replace function public.meca_push_types_transactionnels_nouveaux() returns text[] language sql immutable set search_path='' as $$
 select array['passif_correspondance','passif_paiement','web_paiement','humaine_empreinte','humaine_capture','humaine_annulation','avis_client','prestige_inscription','prestige_concierge','prestige_message','prestige_marche','prestige_paiement','prestige_urgence']::text[];
$$;

-- Reserve the founder tariff and create the annual quote atomically.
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
 f:=p_tier||'_founder';cap:=case when p_tier='black' then 100 else 20 end;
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
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,status,details) values(p_uid,case when p_tier='black' then 'Adhésion Prestige BLACK' else 'Adhésion Prestige GOLD VIP' end,'membership','Adhésion annuelle directe','contacted',jsonb_build_object('payment','annuel','offer_tier',f,'annual_amount',price)) returning id into rid;
 insert into public.meca_prestige_work(id,stage,quote) values(rid,'client_wait',jsonb_build_object('payment_confirmed',true,'payment_amount',price,'client_description','Adhésion de douze mois, règlement annuel sans renouvellement automatique.'));
 return jsonb_build_object('id',rid,'amount',price);
end $$;
revoke all on function public.meca_prestige_annual_quote(uuid,text,int) from public,anon,authenticated;
grant execute on function public.meca_prestige_annual_quote(uuid,text,int) to service_role;
