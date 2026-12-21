alter table public.meca_prestige_cars add column if not exists ownership_ended_at timestamptz, add column if not exists ownership_confirmed_at timestamptz not null default now(), add column if not exists ownership_reminded_at timestamptz, add column if not exists ownership_verified_at timestamptz;
alter table public.meca_prestige_members add column if not exists ownership_grace_until timestamptz;
update public.meca_prestige_cars c set ownership_verified_at=m.admission_verified_at from public.meca_prestige_members m where m.admission_car_id=c.id and m.user_id=c.owner_id and m.admission_verified_at is not null and c.ownership_verified_at is null;
create or replace function public.meca_prestige_ownership_end(p_owner uuid,p_car uuid) returns jsonb language plpgsql set search_path=public as $$
declare c meca_prestige_cars%rowtype; m meca_prestige_members%rowtype; deadline timestamptz;
begin
 select * into m from meca_prestige_members where user_id=p_owner and status='approved' for update;
 if not found then raise exception 'Membre non validé'; end if;
 select * into c from meca_prestige_cars where id=p_car and owner_id=p_owner and coalesce(details->>'market_origin','')<>'external' for update;
 if not found then raise exception 'Véhicule introuvable'; end if;
 if c.ownership_ended_at is not null then return jsonb_build_object('ok',true,'deadline',m.ownership_grace_until); end if;
 update meca_prestige_cars set ownership_ended_at=now(),status='withdrawn',public_details='{}'::jsonb,published_at=null where id=p_car;
 deadline:=m.ownership_grace_until;
 if m.user_id<>'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7' and not exists(select 1 from meca_prestige_cars where owner_id=p_owner and ownership_ended_at is null and coalesce(details->>'market_origin','')<>'external' and (ownership_verified_at is not null or status='published')) then
  deadline:=coalesce(deadline,now()+interval '30 days');
  update meca_prestige_members set ownership_grace_until=deadline where user_id=p_owner;
 end if;
 insert into meca_prestige_inbox(owner_id,direction,kind,body,related_id,event_key) values(p_owner,'to_admin','message','Fin de possession déclarée : '||coalesce(c.details->>'brand','')||' '||coalesce(c.details->>'model','')||case when deadline is not null then '. Transition : nouveau véhicule à valider sous 30 jours.' else '.' end,p_car,'ownership:end:'||p_car) on conflict(event_key) do nothing;
 if deadline is not null then
 insert into meca_prestige_inbox(owner_id,direction,kind,body,event_key) values(p_owner,'to_member','message','Vous disposez de 30 jours pour rechercher activement un nouveau véhicule de prestige et faire valider sa propriété. Déclarez votre recherche dans Mes voitures de rêve (Recherche active).','ownership:start:'||p_owner||':'||extract(epoch from deadline)) on conflict(event_key) do nothing;
 end if;
 return jsonb_build_object('ok',true,'deadline',deadline);
end $$;
create or replace function public.meca_prestige_ownership_verify(p_car uuid) returns jsonb language plpgsql set search_path=public as $$
declare c meca_prestige_cars%rowtype; oid uuid;
begin
 select owner_id into oid from meca_prestige_cars where id=p_car;
 perform 1 from meca_prestige_members where user_id=oid and status='approved' for update;
 if not found then raise exception 'Membre non validé'; end if;
 select * into c from meca_prestige_cars where id=p_car and ownership_ended_at is null and coalesce(details->>'market_origin','')<>'external' for update;
 if not found or not exists(select 1 from meca_prestige_files where car_id=p_car and owner_id=oid and kind='registration') then raise exception 'Carte grise requise'; end if;
 update meca_prestige_cars set ownership_verified_at=now(),ownership_confirmed_at=now() where id=p_car;
 update meca_prestige_members set ownership_grace_until=null where user_id=oid;
 insert into meca_prestige_inbox(owner_id,direction,kind,body,related_id) values(oid,'to_member','message','La possession de votre véhicule de prestige a été validée par Éric. Votre garage est à jour.',p_car);
 return jsonb_build_object('ok',true);
end $$;
create or replace function public.meca_prestige_ownership_sweep() returns void language plpgsql set search_path=public as $$
begin
 with due as (update meca_prestige_cars c set ownership_reminded_at=now() from meca_prestige_members m where c.owner_id=m.user_id and m.status='approved' and c.ownership_ended_at is null and coalesce(c.details->>'market_origin','')<>'external' and greatest(c.ownership_confirmed_at,coalesce(c.ownership_reminded_at,c.ownership_confirmed_at))<=now()-interval '3 months' returning c.*)
 insert into meca_prestige_inbox(owner_id,direction,kind,body,related_id,event_key) select owner_id,'to_member','message','Vérification trimestrielle du garage : possédez-vous toujours votre '||coalesce(details->>'brand','')||' '||coalesce(details->>'model','')||' ? Confirmez sa possession ou déclarez sa sortie dans Mon Garage.',id,'ownership:quarter:'||id||':'||extract(epoch from ownership_reminded_at) from due on conflict(event_key) do nothing;
 insert into meca_prestige_inbox(owner_id,direction,kind,body,event_key)
 select m.user_id,'to_member','message',case n.j when 15 then 'Il vous reste environ 15 jours pour faire valider votre nouveau véhicule de prestige.' when 25 then 'Il vous reste environ 5 jours : transmettez votre justificatif de propriété ou contactez Éric.' else 'Votre période de transition de 30 jours est terminée. Contactez Éric pour régulariser votre adhésion.' end,'ownership:grace:'||m.user_id||':'||extract(epoch from m.ownership_grace_until)||':'||n.j
 from meca_prestige_members m cross join (values(15),(25),(30)) n(j) where m.status='approved' and m.ownership_grace_until is not null and now()>=m.ownership_grace_until-(30-n.j)*interval '1 day' on conflict(event_key) do nothing;
 insert into meca_prestige_inbox(owner_id,direction,kind,body,event_key)
 select user_id,'to_admin','message','Transition de 30 jours expirée : aucun nouveau véhicule de prestige validé. Décision présidentielle requise.','ownership:expired:'||user_id||':'||extract(epoch from ownership_grace_until) from meca_prestige_members where status='approved' and ownership_grace_until<=now() on conflict(event_key) do nothing;
end $$;
revoke all on function public.meca_prestige_ownership_end(uuid,uuid),public.meca_prestige_ownership_verify(uuid),public.meca_prestige_ownership_sweep() from public,anon,authenticated;
grant execute on function public.meca_prestige_ownership_end(uuid,uuid),public.meca_prestige_ownership_verify(uuid),public.meca_prestige_ownership_sweep() to service_role;
select cron.schedule('meca-prestige-ownership-daily','10 8 * * *','select public.meca_prestige_ownership_sweep()');
create or replace function public.meca_prestige_ownership_archive_guard() returns trigger language plpgsql set search_path=public as $$ begin if old.ownership_ended_at is not null then new.ownership_ended_at:=old.ownership_ended_at; new.status:='withdrawn'; new.public_details:='{}'::jsonb; new.published_at:=null; end if; return new; end $$;
drop trigger if exists meca_prestige_ownership_archive_guard on public.meca_prestige_cars;
create trigger meca_prestige_ownership_archive_guard before update on public.meca_prestige_cars for each row execute function public.meca_prestige_ownership_archive_guard();
revoke all on function public.meca_prestige_ownership_archive_guard() from public,anon,authenticated;