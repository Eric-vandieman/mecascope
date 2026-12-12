alter table public.meca_client_push_events
 drop constraint meca_client_push_events_event_type_check,
 add constraint meca_client_push_events_event_type_check
 check (event_type in ('devis_disponible','piece_trouvee','message_vehicule'));

create function public.meca_client_push_vehicle_message_trigger()
returns trigger language plpgsql security definer set search_path to '' as $$
declare d record; rowid uuid; hook_secret text;
begin
 select x.id,x.particulier_id,x.reference into d
 from public.meca_demandes_unitaires x
 where x.id=new.dossier_id and x.supprime_admin_le is null
   and x.details->>'_meca_intake_kind'='vehicle' and x.initial_paid_at is not null
   and x.particulier_id is not null
   and exists(select 1 from public.meca_client_push_subscriptions s where s.utilisateur=x.particulier_id and s.actif);
 if not found then return new; end if;
 insert into public.meca_client_push_events(event_key,utilisateur,dossier_id,event_type,reference)
 values('message_vehicule:'||new.id::text,d.particulier_id,d.id,'message_vehicule',d.reference)
 on conflict(event_key) do nothing returning id into rowid;
 if rowid is null then return new; end if;
 begin
  select decrypted_secret into hook_secret from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1;
  if hook_secret is not null then
   perform net.http_post(url:='https://mecascope-administration.vercel.app/api/push',
    body:=jsonb_build_object('action','dispatch-client','id',rowid),
    headers:=jsonb_build_object('Content-Type','application/json','X-Meca-Push-Secret',hook_secret),
    timeout_milliseconds:=7000);
  end if;
 exception when others then
  update public.meca_client_push_events set derniere_erreur='Envoi du webhook différé' where id=rowid;
 end;
 return new;
exception when others then
 -- A notification failure must not block the persisted conversation or its existing email flow.
 raise warning 'Événement push véhicule non enregistré (%)',SQLSTATE;
 return new;
end $$;

revoke all on function public.meca_client_push_vehicle_message_trigger() from public,anon,authenticated;
create trigger meca_client_push_vehicle_message_after_insert
 after insert on public.meca_messages_dossiers for each row
 when (new.auteur='administrateur')
 execute function public.meca_client_push_vehicle_message_trigger();

create or replace function public.meca_client_push_claim(p_secret text, p_id uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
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
 from public.meca_client_push_subscriptions where utilisateur=n.utilisateur and actif));
end $$;
