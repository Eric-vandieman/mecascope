-- Reserve the founder tariff and create the annual quote atomically.
create or replace function public.meca_prestige_annual_quote(p_uid uuid,p_tier text,p_amount int)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m record; q record; f text; cap int; n int; price int; rid uuid;
begin
 if p_tier not in ('black','gold') or p_uid='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid then raise exception 'Carte invalide';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,0));
 select * into m from public.meca_prestige_members where user_id=p_uid for update;
 if not found or m.status<>'approved' or (m.privilege_tier<>'classic' and m.privilege_until>now()) then raise exception 'Membre non éligible';end if;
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
create or replace function public.meca_prestige_activate_annual() returns trigger language plpgsql security invoker set search_path='' as $$
declare q record; tier text; expires timestamptz;
begin
 if new.status=old.status then return new;end if;
 select * into q from public.meca_prestige_concierge where id=new.id and owner_id=new.owner_id and service_key='membership';
 if not found then return new;end if;
 tier:=q.details->>'offer_tier';
 if tier is null or tier not in ('black','black_founder','gold','gold_founder') or q.details->>'annual_amount' is distinct from new.amount::text then return new;end if;
 if new.paid_at is null then return new;end if;
 expires:=new.paid_at+interval '12 months';
 if new.status='paid' then
 update public.meca_prestige_members set privilege_tier=tier,privilege_until=expires where user_id=new.owner_id and status='approved' and user_id<>'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid;
 update public.meca_prestige_concierge set status='closed' where id=new.id;
 elsif new.status='refunded' then
 update public.meca_prestige_members set privilege_tier='classic',privilege_until=null where user_id=new.owner_id and privilege_tier=tier and privilege_until=expires;
 end if;
 return new;
end $$;
revoke all on function public.meca_prestige_activate_annual() from public,anon,authenticated;
grant execute on function public.meca_prestige_activate_annual() to service_role;
create trigger meca_prestige_activate_annual after update of status on public.meca_prestige_payments for each row execute function public.meca_prestige_activate_annual();

-- Separate the Prestige device subscriptions and notification preferences.
alter table public.meca_client_push_subscriptions add column if not exists prestige boolean not null default false;
create table public.meca_prestige_push_preferences(owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,category text not null check(category in ('message','radar','gazette','offre','rappel','devis','paiement','inscription')),enabled boolean not null default true,primary key(owner_id,category));
alter table public.meca_prestige_push_preferences enable row level security;
revoke all on public.meca_prestige_push_preferences from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_push_preferences to service_role;
alter table public.meca_client_push_events alter column dossier_id drop not null;
alter table public.meca_client_push_events drop constraint meca_client_push_events_event_type_check,
 add constraint meca_client_push_events_event_type_check check(event_type in ('devis_disponible','piece_trouvee','message_vehicule','prestige_message','prestige_radar','prestige_gazette','prestige_offre','prestige_rappel','prestige_devis','prestige_paiement','prestige_inscription')),
 add constraint meca_client_push_events_dossier_channel check((event_type like 'prestige_%' and dossier_id is null) or (event_type not like 'prestige_%' and dossier_id is not null));
create or replace function public.meca_prestige_member_push(p_uid uuid,p_category text,p_key text) returns void language plpgsql security definer set search_path='' as $$
declare rid uuid; sec text;
begin
 if not exists(select 1 from public.meca_prestige_members where user_id=p_uid and status='approved') or not exists(select 1 from public.meca_client_push_subscriptions where utilisateur=p_uid and actif and prestige) or not coalesce((select enabled from public.meca_prestige_push_preferences where owner_id=p_uid and category=p_category),true) then return;end if;
 insert into public.meca_client_push_events(event_key,utilisateur,dossier_id,event_type,reference) values('prestige:'||p_key,p_uid,null,'prestige_'||p_category,'Mécascope Prestige') on conflict(event_key) do nothing returning id into rid;
 if rid is null then return;end if;
 select decrypted_secret into sec from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1;
 if sec is not null then perform net.http_post(url:='https://mecascope-administration.vercel.app/api/push',body:=jsonb_build_object('action','dispatch-client','id',rid),headers:=jsonb_build_object('Content-Type','application/json','X-Meca-Push-Secret',sec),timeout_milliseconds:=7000);end if;
exception when others then raise warning 'Prestige notification %',sqlstate;
end $$;
revoke all on function public.meca_prestige_member_push(uuid,text,text) from public,anon,authenticated;
create or replace function public.meca_prestige_push_inbox() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
 if new.direction='to_admin' then perform public.meca_push_enqueue('prestige-inbox:'||new.id::text,'prestige_message','unitaire',new.id,'Prestige · Messages','Nouveau message ou demande à consulter.');
 else
 cat:=case when new.kind like '%radar%' then 'radar' when new.kind like '%gazette%' then 'gazette' when new.kind like '%offer%' then 'offre' when new.kind like '%care%' then 'rappel' else 'message' end;
 perform public.meca_prestige_member_push(new.owner_id,cat,new.id::text);
 end if;return new;
end $$;
revoke all on function public.meca_prestige_push_inbox() from public,anon,authenticated;
create trigger meca_prestige_push_inbox after insert on public.meca_prestige_inbox for each row execute function public.meca_prestige_push_inbox();
create or replace function public.meca_prestige_push_admission() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and new.status='pending' then perform public.meca_push_enqueue('prestige-admission:'||new.user_id::text,'prestige_inscription','unitaire',new.user_id,'Prestige · Candidature','Nouvelle candidature à contrôler.');
 elsif tg_op='UPDATE' and new.status='approved' and old.status is distinct from new.status then perform public.meca_prestige_member_push(new.user_id,'inscription',new.user_id::text||':approved');
 end if;return new;
end $$;
revoke all on function public.meca_prestige_push_admission() from public,anon,authenticated;
create trigger meca_prestige_push_admission after insert or update of status on public.meca_prestige_members for each row execute function public.meca_prestige_push_admission();
create or replace function public.meca_prestige_concierge_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'prestige_concierge','unitaire',new.id,'Prestige · Conciergerie','Nouvelle demande de conciergerie ou carte Privilège.');return new;end $$;
create or replace function public.meca_prestige_interest_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.meca_push_enqueue('prestige-interest:'||new.id::text,'prestige_marche','unitaire',new.id,'Prestige · Marché','Nouvelle prise de contact confidentielle.');return new;end $$;
create or replace function public.meca_prestige_push_quote() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin if new.quote->>'payment_confirmed'='true' and (tg_op='INSERT' or old.quote is distinct from new.quote) then select owner_id into uid from public.meca_prestige_concierge where id=new.id;perform public.meca_prestige_member_push(uid,'devis',new.id::text||':'||new.updated_at::text);end if;return new;end $$;
revoke all on function public.meca_prestige_push_quote() from public,anon,authenticated;
create trigger meca_prestige_push_quote after insert or update of quote on public.meca_prestige_work for each row execute function public.meca_prestige_push_quote();
create or replace function public.meca_prestige_push_paid() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.status='paid' and old.status is distinct from new.status then perform public.meca_push_enqueue('prestige-paid:'||new.id::text,'prestige_paiement','unitaire',new.id,'Prestige · Paiement','Règlement Stripe confirmé.');perform public.meca_prestige_member_push(new.owner_id,'paiement',new.id::text||':paid');end if;return new;end $$;
revoke all on function public.meca_prestige_push_paid() from public,anon,authenticated;
create trigger meca_prestige_push_paid after update of status on public.meca_prestige_payments for each row execute function public.meca_prestige_push_paid();
CREATE OR REPLACE FUNCTION public.meca_client_push_claim(p_secret text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n record;
begin
 if p_secret is null or p_secret is distinct from
 (select decrypted_secret from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1)
 then raise insufficient_privilege; end if;
 update public.meca_client_push_events e set envoi_etat='sending',
 envoi_tentatives=envoi_tentatives+1,derniere_tentative=now()
 where e.id=p_id and
 (envoi_etat in ('pending','error') or (envoi_etat='sending' and derniere_tentative<now()-interval '3 minutes'))
 and envoi_tentatives<8
 and (e.event_type<>'message_vehicule' or exists(
  select 1 from public.meca_demandes_unitaires d where d.id=e.dossier_id and d.particulier_id=e.utilisateur
   and d.supprime_admin_le is null and d.details->>'_meca_intake_kind'='vehicle' and d.initial_paid_at is not null))
 returning e.* into n;
 if not found then return jsonb_build_object('claimed',false);end if;
 return jsonb_build_object('claimed',true,'id',n.id,'event_type',n.event_type,'reference',n.reference,'dossier_id',n.dossier_id,
 'subscribers',(select coalesce(jsonb_agg(jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_secret))),'[]'::jsonb)
 from public.meca_client_push_subscriptions where utilisateur=n.utilisateur and actif and prestige=(n.event_type like 'prestige_%') and (n.event_type not like 'prestige_%' or (exists(select 1 from public.meca_prestige_members where user_id=n.utilisateur and status='approved') and coalesce((select enabled from public.meca_prestige_push_preferences where owner_id=n.utilisateur and category=substring(n.event_type from 10)),true)))));
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_push_claim(p_secret text, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n record;
begin
 if p_secret is null or p_secret is distinct from
 (select decrypted_secret from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1)
 then raise insufficient_privilege;end if;
 update public.meca_admin_notifications set envoi_etat='sending',
 envoi_tentatives=envoi_tentatives+1,derniere_tentative=now()
 where id=p_id and (envoi_etat in ('pending','error') or (envoi_etat='sending' and derniere_tentative<now()-interval '3 minutes'))
 and envoi_tentatives<8
 returning * into n;
 if not found then return jsonb_build_object('claimed',false);end if;
 return jsonb_build_object('claimed',true,'id',n.id,'event_type',n.event_type,
  'reference',n.reference,'source_type',n.source_type,'dossier_id',n.dossier_id,
  'subscribers',(select coalesce(jsonb_agg(jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_secret))),'[]'::jsonb)
    from public.meca_push_subscriptions s where s.actif and coalesce((select p.push_enabled from public.meca_admin_notification_preferences p where p.utilisateur=s.utilisateur and p.event_type=n.event_type),case when n.event_type='nouvelle_demande_vehicule' then
      coalesce((select p.push_enabled from public.meca_admin_notification_preferences p where p.utilisateur=s.utilisateur and p.event_type='nouvelle_demande'),true)
      when n.event_type like 'prestige_%' then true else n.event_type <> all(public.meca_push_types_transactionnels_nouveaux()) end)));
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_push_preferences_lire()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege; end if;
 return (
   select coalesce(jsonb_agg(jsonb_build_object('event_type',v.event_type,'push_enabled',v.push_enabled,'center_enabled',v.center_enabled) order by v.event_type),'[]'::jsonb)
   from (
     select p.event_type,p.push_enabled,p.center_enabled from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid()
     union all
     select n.kind,(n.kind like 'prestige_%'),true from unnest(public.meca_push_types_transactionnels_nouveaux()) n(kind)
     where not exists(select 1 from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type=n.kind)
     union all
     select 'nouvelle_demande_vehicule',coalesce(generic.push_enabled,true),coalesce(generic.center_enabled,true)
     from (select 1) base_defaults
     left join public.meca_admin_notification_preferences generic on generic.utilisateur=auth.uid() and generic.event_type='nouvelle_demande'
     where not exists(select 1 from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type='nouvelle_demande_vehicule')
   ) v
 );
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_push_types_transactionnels_nouveaux()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select array['passif_correspondance','passif_paiement','web_paiement','humaine_empreinte',
  'humaine_capture','humaine_annulation','avis_client','prestige_inscription','prestige_concierge','prestige_message','prestige_marche','prestige_paiement']::text[];
$function$
;

