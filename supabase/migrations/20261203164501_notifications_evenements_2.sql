-- Lit le cycle de paiement déjà confirmé par Stripe, sans contact client.
ALTER TABLE public.meca_admin_notifications
 DROP CONSTRAINT meca_admin_notifications_source_type_check,
 ADD CONSTRAINT meca_admin_notifications_source_type_check
 CHECK(source_type IN ('unitaire','professionnel','passif','web'));

CREATE OR REPLACE FUNCTION public.meca_push_types_transactionnels_nouveaux()
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT array['passif_correspondance','passif_paiement','web_paiement','humaine_empreinte','humaine_capture','humaine_annulation']::text[] $$;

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
 'nouvelle_demande','demande_urgente','nouvelle_demande_pro','demande_pro_validee','devis_emis','devis_accepte','devis_refuse','paiement_initial','dossier_urgent','solde_regle','message_client','piece_trouvee','recherche_infructueuse'
 ] || public.meca_push_types_transactionnels_nouveaux()) or p_push is null or p_center is null then raise exception 'Type ou option de notification non valide';end if;
 insert into public.meca_admin_notification_preferences(utilisateur,event_type,push_enabled,center_enabled)
 values(auth.uid(),p_type,p_push,p_center)
 on conflict(utilisateur,event_type) do update set push_enabled=excluded.push_enabled,center_enabled=excluded.center_enabled,modifie_le=now();
 return jsonb_build_object('event_type',p_type,'push_enabled',p_push,'center_enabled',p_center);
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
    from public.meca_push_subscriptions s where s.actif and coalesce((select p.push_enabled from public.meca_admin_notification_preferences p where p.utilisateur=s.utilisateur and p.event_type=n.event_type),n.event_type <> all(public.meca_push_types_transactionnels_nouveaux()))));
end $function$
;

CREATE OR REPLACE FUNCTION public.meca_push_on_passif_transactionnel()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
 IF NEW.statut IN ('veille','contacte') AND (NEW.expire_le is null OR NEW.expire_le>now()) AND NEW.consentement_veille_le IS NOT NULL
    AND NEW.correspondance_revision>OLD.correspondance_revision THEN
  PERFORM public.meca_push_enqueue('passif_correspondance:'||NEW.id||':'||NEW.correspondance_revision,
   'passif_correspondance','passif',NEW.id,'Recherche passive','Une nouvelle piste de veille est à vérifier.');
 END IF;
 IF NEW.statut='paye' AND NEW.paiement_confirme_le IS NOT NULL AND OLD.paiement_confirme_le IS NULL AND NEW.stripe_session_id IS NOT NULL THEN
  PERFORM public.meca_push_enqueue('passif_paiement:'||NEW.id,
   'passif_paiement','passif',NEW.id,'Recherche passive','Paiement de la recherche passive confirmé (7,90 €).');
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER meca_push_passif_transactionnel
AFTER UPDATE OF pistes,paiement_confirme_le ON public.meca_clients_passifs
FOR EACH ROW EXECUTE FUNCTION public.meca_push_on_passif_transactionnel();

CREATE OR REPLACE FUNCTION public.meca_push_on_web_paiement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
 IF NEW.statut='payee' AND NEW.payee_le IS NOT NULL AND OLD.payee_le IS NULL
    AND NEW.stripe_payment_intent_id IS NOT NULL AND NEW.montant_centimes>0 THEN
  PERFORM public.meca_push_enqueue('web_paiement:'||NEW.id,
   'web_paiement','web',NEW.recherche_id,'Recherche Web','Paiement d’une recherche Web confirmé.');
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER meca_push_web_paiement
AFTER UPDATE OF statut,payee_le ON mecascope_interne.auto_commandes
FOR EACH ROW EXECUTE FUNCTION public.meca_push_on_web_paiement();

CREATE OR REPLACE FUNCTION public.meca_push_on_humaine_transactionnel()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_type text; v_message text;
BEGIN
 IF NEW.mode_paiement IS DISTINCT FROM 'empreinte'
    OR nullif(NEW.empreinte_payment_intent,'') IS NULL THEN RETURN NEW; END IF;
 IF NEW.empreinte_statut='autorisee' AND NEW.empreinte_autorisee_le IS NOT NULL
    AND (NEW.empreinte_statut IS DISTINCT FROM OLD.empreinte_statut OR NEW.empreinte_payment_intent IS DISTINCT FROM OLD.empreinte_payment_intent) THEN
  v_type:='humaine_empreinte'; v_message:='Empreinte bancaire autorisée, sans débit.';
 ELSIF NEW.empreinte_statut='capturee' AND NEW.empreinte_capturee_le IS NOT NULL
    AND (NEW.empreinte_statut IS DISTINCT FROM OLD.empreinte_statut OR NEW.empreinte_payment_intent IS DISTINCT FROM OLD.empreinte_payment_intent) THEN
  v_type:='humaine_capture'; v_message:='Paiement de la recherche humaine encaissé.';
 ELSIF NEW.empreinte_statut='annulee' AND NEW.empreinte_annulee_le IS NOT NULL
    AND (NEW.empreinte_statut IS DISTINCT FROM OLD.empreinte_statut OR NEW.empreinte_payment_intent IS DISTINCT FROM OLD.empreinte_payment_intent) THEN
  v_type:='humaine_annulation'; v_message:='Empreinte bancaire annulée, sans débit.';
 END IF;
 IF v_type IS NOT NULL THEN
  PERFORM public.meca_push_enqueue(v_type||':'||NEW.id||':'||pg_catalog.md5(NEW.empreinte_payment_intent),
   v_type,'unitaire',NEW.id,'Recherche humaine',v_message);
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER meca_push_humaine_transactionnel
AFTER UPDATE OF empreinte_statut,empreinte_autorisee_le,empreinte_capturee_le,empreinte_annulee_le,empreinte_payment_intent ON public.meca_demandes_unitaires
FOR EACH ROW EXECUTE FUNCTION public.meca_push_on_humaine_transactionnel();

REVOKE ALL ON FUNCTION public.meca_push_types_transactionnels_nouveaux() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meca_push_on_passif_transactionnel() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meca_push_on_web_paiement() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.meca_push_on_humaine_transactionnel() FROM PUBLIC, anon, authenticated;

