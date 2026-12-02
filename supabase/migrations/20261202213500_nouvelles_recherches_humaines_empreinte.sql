-- New 2.0 human requests use the established manual-capture dossier flow.
-- The web purchase itself is never used as a debit mandate.
ALTER TABLE public.meca_demandes_unitaires
 DROP CONSTRAINT meca_devis_acompte_inferieur_total,
 ADD CONSTRAINT meca_devis_acompte_inferieur_total CHECK (
  (devis_total_personnalise_centimes IS NULL AND devis_acompte_personnalise_centimes IS NULL)
  OR (devis_total_personnalise_centimes IS NOT NULL AND devis_acompte_personnalise_centimes IS NOT NULL
     AND devis_acompte_personnalise_centimes<devis_total_personnalise_centimes)
  OR (mode_paiement='empreinte' AND coalesce(details->>'_meca_human_hold_v1','')='true'
     AND coalesce(devis_total_personnalise_centimes,0) IN (3990,6990) AND devis_acompte_personnalise_centimes IS NULL)
 );

CREATE OR REPLACE FUNCTION mecascope_interne.human_hold_web_credit(p_user uuid,p_recherche uuid)
RETURNS integer LANGUAGE sql STABLE SET search_path TO '' AS $body$
 SELECT coalesce((
  SELECT c.montant_centimes FROM mecascope_interne.auto_commandes c
  WHERE c.recherche_id=p_recherche AND c.utilisateur=p_user AND c.statut='payee' AND c.montant_centimes IN (490,990)
  AND NOT EXISTS(SELECT 1 FROM mecascope_interne.auto_reclamations r
    WHERE r.recherche_id=c.recherche_id AND r.utilisateur=p_user AND r.type_demande<>'credit_humain'
    AND r.statut IN ('acceptee','remboursement_a_effectuer','remboursement_en_cours','remboursee'))
  LIMIT 1
 ),0);
$body$;
REVOKE ALL ON FUNCTION mecascope_interne.human_hold_web_credit(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.meca_human_empreinte_apercu(p_recherche uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (
   SELECT 1 FROM mecascope_interne.recherches_autonomes
   WHERE id=p_recherche AND utilisateur=auth.uid() AND statut='terminee')
 THEN RAISE EXCEPTION 'Recherche web inaccessible' USING errcode='42501'; END IF;
 RETURN jsonb_build_object('credit_centimes',mecascope_interne.human_hold_web_credit(auth.uid(),p_recherche));
END $body$;
REVOKE ALL ON FUNCTION public.meca_human_empreinte_apercu(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.meca_human_empreinte_apercu(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.meca_human_empreinte_deposer(
 p_user uuid,p_id uuid,p_token_hash text,p_input jsonb,p_web uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
DECLARE
 source jsonb; form jsonb; prior public.meca_demandes_unitaires%ROWTYPE;
 formule text:=p_input->>'formule'; express text:=p_input->>'express';
 reservation boolean:=coalesce(p_input->'reservation'='true'::jsonb,false);
 livraison boolean:=coalesce(p_input->'livraison'='true'::jsonb,false);
 budget text:=nullif(p_input->>'budget',''); courriel text:=p_input->>'email';
 cap integer; credit integer:=0; base integer;
BEGIN
 IF coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 THEN RAISE EXCEPTION 'Accès serveur uniquement' USING errcode='42501'; END IF;
 IF p_user IS NULL OR p_id IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
  OR formule IS NULL OR formule NOT IN ('ciblee','expert') OR express IS NULL OR express NOT IN ('aucune','24h','48h')
  OR p_input->'engagement' IS DISTINCT FROM 'true'::jsonb OR p_input->'demarrage' IS DISTINCT FROM 'true'::jsonb
  OR p_input->'retractation' IS DISTINCT FROM 'true'::jsonb
  OR (budget IS NULL AND p_input->'sans_plafond' IS DISTINCT FROM 'true'::jsonb)
  OR (budget IS NOT NULL AND budget !~ '^[0-9]{1,6}([.][0-9]{1,2})?$')
  OR length(coalesce(p_input->>'contact','')) NOT BETWEEN 2 AND 120
  OR length(coalesce(courriel,'')) NOT BETWEEN 5 AND 254 OR courriel !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  OR courriel ~* '@sessions[.]mecascope[.]fr$'
  OR length(regexp_replace(coalesce(p_input->>'telephone',''),'[^0-9]','','g')) NOT BETWEEN 9 AND 15
 THEN RAISE EXCEPTION 'Identité, options, budget et accords valides requis' USING errcode='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_user::text),938145);
 IF p_web IS NOT NULL THEN
  SELECT criteres INTO source FROM mecascope_interne.recherches_autonomes
  WHERE id=p_web AND utilisateur=p_user AND statut='terminee';
  IF NOT FOUND THEN RAISE EXCEPTION 'Recherche web inaccessible' USING errcode='42501';END IF;
  -- Preserve the criteria actually submitted for the eligible Web dossier, not form values from another tab.
  form:=coalesce(source->'saisie_formulaire','{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object(
   'vehicleType',source->'vehicleType','brand',source->'brand','model',source->'model','year',source->'year','vin',source->'vin',
   'part',source->'part','engine',source->'engine','gearbox',source->'gearbox','fuel',source->'fuel','ref',source->'ref',
   'gearbox_ref',source->'gearbox_ref','acceptCompatible',source->'acceptCompatible','notes',source->'description_precise'));
  IF EXISTS(SELECT 1 FROM mecascope_interne.auto_recherches_humaines h
   WHERE h.recherche_id=p_web AND h.utilisateur=p_user AND h.statut IN ('en_cours','piece_trouvee'))
  THEN RAISE EXCEPTION 'Une recherche humaine est déjà engagée sur ce dossier' USING errcode='22023'; END IF;
  credit:=mecascope_interne.human_hold_web_credit(p_user,p_web);
 ELSE
  form:=p_input->'criteres';
 END IF;
 IF coalesce(jsonb_typeof(form),'')<>'object' OR length(form::text)>6500
  OR length(coalesce(form->>'brand',''))<1 OR length(coalesce(form->>'model',''))<1
  OR length(coalesce(form->>'part',''))<3
 THEN RAISE EXCEPTION 'Critères véhicule ou pièce incomplets' USING errcode='22023';END IF;
 base:=CASE WHEN formule='expert' THEN 6990 ELSE 3990 END;
 cap:=base-credit+CASE WHEN express='24h' THEN 5000 WHEN express='48h' THEN 2000 ELSE 0 END
  +CASE WHEN reservation THEN 500 ELSE 0 END+CASE WHEN livraison THEN 2000 ELSE 0 END;

 SELECT * INTO prior FROM public.meca_demandes_unitaires WHERE id=p_id;
 IF NOT FOUND AND p_web IS NOT NULL THEN
  SELECT * INTO prior FROM public.meca_demandes_unitaires WHERE details->>'_meca_web_recherche'=p_web::text
    AND details->>'_meca_human_session'=p_user::text
    AND details->>'_meca_human_hold_v1'='true'
    AND coalesce(empreinte_statut,'en_attente') NOT IN ('annulee','expiree')
    AND supprime_admin_le IS NULL LIMIT 1;
 END IF;
 IF prior.id IS NOT NULL THEN
  IF prior.details->>'_meca_human_session' IS DISTINCT FROM p_user::text
     OR prior.supprime_admin_le IS NOT NULL
  THEN RAISE EXCEPTION 'Dossier non accessible' USING errcode='42501';END IF;
  RETURN jsonb_build_object('id',prior.id,'reference',prior.reference,'reprise',true);
 END IF;
 IF (p_input->>'montant_attendu') IS DISTINCT FROM cap::text THEN
  RAISE EXCEPTION 'Le montant de l’empreinte a changé. Vérifiez le nouveau récapitulatif.' USING errcode='22023';
 END IF;
 form:=form||jsonb_build_object('budget',budget,'searchZone',CASE WHEN formule='expert' THEN 'monde' ELSE 'france' END,
   '_meca_human_hold_v1',true,'_meca_human_session',p_user,'_meca_web_recherche',p_web,
   '_meca_livraison_souhaitee',livraison,'_meca_web_credit_centimes',credit,'_meca_reservation_devis_centimes',500,
   '_meca_human_hold_max_centimes',cap,'_meca_consentement_version','humain-empreinte-20261202',
   '_meca_demarrage_anticipe',true,'_meca_retractation_explicite',true);
 INSERT INTO public.meca_demandes_unitaires(id,reference,contact,email,telephone,details,statut,offre,
  jeton_hash,mode_paiement,devis_decision,devis_accepte_le,devis_total_personnalise_centimes,express_option,
  reservation_option,options_paiement_avance,sans_plafond_confirme,empreinte_statut,urgent)
 VALUES(p_id,'MEC-H-'||upper(substr(replace(p_id::text,'-',''),1,12)),p_input->>'contact',courriel,p_input->>'telephone',form,
  'devis_envoye',formule,p_token_hash,'empreinte','accepte',now(),base,nullif(express,'aucune'),reservation,true,budget IS NULL,'en_attente',express<>'aucune')
 RETURNING * INTO prior;
 RETURN jsonb_build_object('id',prior.id,'reference',prior.reference,'montant_centimes',cap);
END $body$;
REVOKE ALL ON FUNCTION public.meca_human_empreinte_deposer(uuid,uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meca_human_empreinte_deposer(uuid,uuid,text,jsonb,uuid) TO service_role;

-- Freeze the accepted commercial scope; a change requires a new customer quote.
CREATE OR REPLACE FUNCTION mecascope_interne.proteger_devis_humain_empreinte()
RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $body$
BEGIN
 IF old.details->>'_meca_human_hold_v1'='true' AND (
  new.offre IS DISTINCT FROM old.offre OR new.express_option IS DISTINCT FROM old.express_option
  OR new.reservation_option IS DISTINCT FROM old.reservation_option
  OR new.devis_total_personnalise_centimes IS DISTINCT FROM old.devis_total_personnalise_centimes
  OR new.devis_acompte_personnalise_centimes IS DISTINCT FROM old.devis_acompte_personnalise_centimes
  OR new.sans_plafond_confirme IS DISTINCT FROM old.sans_plafond_confirme
  OR new.mode_paiement IS DISTINCT FROM old.mode_paiement
  OR new.devis_decision IS DISTINCT FROM old.devis_decision
  OR new.devis_accepte_le IS DISTINCT FROM old.devis_accepte_le
  OR new.email IS DISTINCT FROM old.email
  OR EXISTS(SELECT 1 FROM unnest(ARRAY['vehicleType','brand','model','year','engine','vin','ref','gearbox_ref',
   'part','notes','budget','searchZone','acceptCompatible','_meca_human_hold_v1','_meca_human_session',
   '_meca_web_recherche','_meca_web_credit_centimes','_meca_livraison_souhaitee','_meca_human_hold_max_centimes',
   '_meca_reservation_devis_centimes','_meca_consentement_version','_meca_demarrage_anticipe','_meca_retractation_explicite']) AS k
   WHERE old.details->k IS DISTINCT FROM new.details->k)
 ) THEN RAISE EXCEPTION 'Le devis accepté et ses options ne peuvent pas être modifiés.' USING errcode='22023';END IF;
 RETURN new;
END $body$;
REVOKE ALL ON FUNCTION mecascope_interne.proteger_devis_humain_empreinte() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS proteger_devis_humain_empreinte ON public.meca_demandes_unitaires;
CREATE TRIGGER proteger_devis_humain_empreinte BEFORE UPDATE ON public.meca_demandes_unitaires
FOR EACH ROW EXECUTE FUNCTION mecascope_interne.proteger_devis_humain_empreinte();
