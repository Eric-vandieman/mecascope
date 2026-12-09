-- Vehicle intake shares the legacy per-dossier queue key and installed triggers.
-- No historical backfill or new subscriptions. Explicit vehicle choices override
-- the corresponding general request setting until the admin changes them.

CREATE OR REPLACE FUNCTION public.meca_push_on_unitaire()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if TG_OP='INSERT' then
   if NEW.details->>'_meca_intake_kind'='vehicle' then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande_vehicule','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche de véhicule enregistrée');
   elsif NEW.urgent then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'demande_urgente','unitaire',NEW.id,NEW.reference,'🚨 DEMANDE URGENTE — à examiner en priorité (Express non souscrit)');
   else
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche enregistrée');
   end if;
   return NEW;
 end if;
 if NEW.statut='reussite' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:reussite:'||NEW.id,'piece_trouvee','unitaire',NEW.id,NEW.reference,'Une source compatible a été trouvée ; résultat à consulter');
 end if;
 if NEW.statut='echec' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:echec:'||NEW.id,'recherche_infructueuse','unitaire',NEW.id,NEW.reference,'La recherche est clôturée sans résultat');
 end if;
 if NEW.initial_paid_at is not null and OLD.initial_paid_at is null then
   perform public.meca_push_enqueue('paiement:initial:'||NEW.id,'paiement_initial','unitaire',NEW.id,NEW.reference,'Paiement confirmé : recherche à démarrer');
 end if;
 if NEW.solde_paid_at is not null and OLD.solde_paid_at is null then
   perform public.meca_push_enqueue('paiement:solde:'||NEW.id,'solde_regle','unitaire',NEW.id,NEW.reference,'Paiement du solde confirmé');
 end if;
 if NEW.statut='devis_envoye' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('proposition:'||NEW.id,'devis_emis','unitaire',NEW.id,NEW.reference,'Proposition envoyée, en attente de réponse');
 end if;
 if NEW.devis_decision='accepte' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:accepte:'||NEW.id,'devis_accepte','unitaire',NEW.id,NEW.reference,'Le client a accepté son devis ; paiement initial attendu');
 end if;
 if NEW.devis_decision='refuse' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:refuse:'||NEW.id,'devis_refuse','unitaire',NEW.id,NEW.reference,'Le client a refusé son devis ; dossier clôturé');
 end if;
 if NEW.express_option is not null and OLD.express_option is distinct from NEW.express_option then
   perform public.meca_push_enqueue('urgent:'||NEW.id||':'||NEW.express_option,'dossier_urgent','unitaire',NEW.id,NEW.reference,'Une demande comporte une option Express');
 end if;
 return NEW;
end $function$;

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
     select n.kind,false,true from unnest(public.meca_push_types_transactionnels_nouveaux()) n(kind)
     where not exists(select 1 from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type=n.kind)
     union all
     select 'nouvelle_demande_vehicule',coalesce(generic.push_enabled,true),coalesce(generic.center_enabled,true)
     from (select 1) base_defaults
     left join public.meca_admin_notification_preferences generic on generic.utilisateur=auth.uid() and generic.event_type='nouvelle_demande'
     where not exists(select 1 from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type='nouvelle_demande_vehicule')
   ) v
 );
end $function$;

CREATE OR REPLACE FUNCTION public.meca_push_preferences_modifier(p_type text, p_push boolean, p_center boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege; end if;
 if p_type is null or p_type<>all(array[
 'nouvelle_demande','nouvelle_demande_vehicule','demande_urgente','nouvelle_demande_pro','demande_pro_validee','devis_emis','devis_accepte','devis_refuse','paiement_initial','dossier_urgent','solde_regle','message_client','piece_trouvee','recherche_infructueuse'
 ] || public.meca_push_types_transactionnels_nouveaux()) or p_push is null or p_center is null then raise exception 'Type ou option de notification non valide';end if;
 insert into public.meca_admin_notification_preferences(utilisateur,event_type,push_enabled,center_enabled)
 values(auth.uid(),p_type,p_push,p_center)
 on conflict(utilisateur,event_type) do update set push_enabled=excluded.push_enabled,center_enabled=excluded.center_enabled,modifie_le=now();
 return jsonb_build_object('event_type',p_type,'push_enabled',p_push,'center_enabled',p_center);
end $function$;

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
      else n.event_type <> all(public.meca_push_types_transactionnels_nouveaux()) end)));
end $function$;

CREATE OR REPLACE FUNCTION public.meca_push_center(p_mark_read uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege;end if;
 if p_mark_read is not null then
   update public.meca_admin_notifications set lu_le=coalesce(lu_le,now()) where id=p_mark_read;
 end if;
 return jsonb_build_object(
 'unread',(select count(*) from public.meca_admin_notifications n where n.lu_le is null and coalesce((select p.center_enabled from public.meca_admin_notification_preferences p
   where p.utilisateur=auth.uid() and p.event_type=n.event_type),
   case when n.event_type='nouvelle_demande_vehicule' then
    (select p.center_enabled from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type='nouvelle_demande') end,true)),
 'notifications',(select coalesce(jsonb_agg(to_jsonb(t) order by cree_le desc),'[]'::jsonb)
   from (select id,event_type,source_type,dossier_id,reference,titre,message,cree_le,lu_le
       from public.meca_admin_notifications n where coalesce((select p.center_enabled from public.meca_admin_notification_preferences p
   where p.utilisateur=auth.uid() and p.event_type=n.event_type),
   case when n.event_type='nouvelle_demande_vehicule' then
    (select p.center_enabled from public.meca_admin_notification_preferences p where p.utilisateur=auth.uid() and p.event_type='nouvelle_demande') end,true) order by cree_le desc limit 80)t),
 'subscribed',(select count(*) from public.meca_push_subscriptions where utilisateur=auth.uid() and actif)
 );
end $function$;

