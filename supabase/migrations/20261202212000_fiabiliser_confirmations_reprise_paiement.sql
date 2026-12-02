-- Restore confirmed web basket, human and Express callbacks on PostgREST JSON role claims.
ALTER TABLE mecascope_interne.auto_commandes ADD COLUMN IF NOT EXISTS checkout_revision integer NOT NULL DEFAULT 0;
ALTER TABLE mecascope_interne.auto_human_commandes ADD COLUMN IF NOT EXISTS checkout_revision integer NOT NULL DEFAULT 0;
ALTER TABLE mecascope_interne.auto_human_express_commandes ADD COLUMN IF NOT EXISTS checkout_revision integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.meca_auto_valider_paiement(p_commande uuid, p_recherche uuid, p_utilisateur uuid, p_session text, p_montant integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rowcount integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 update mecascope_interne.auto_commandes set statut='payee',payee_le=coalesce(payee_le,now())
 where id=p_commande and recherche_id=p_recherche and utilisateur=p_utilisateur
 and stripe_session_id=p_session and montant_centimes=p_montant and devise='eur'
 and statut in ('en_attente','payee');
 get diagnostics rowcount=row_count;
 return rowcount=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_human_confirmer_paiement(p_commande uuid, p_human uuid, p_utilisateur uuid, p_session text, p_intent text, p_montant integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_session !~ '^cs_live_[A-Za-z0-9_]+$' or p_intent !~ '^pi_[A-Za-z0-9_]+$'
 then raise exception 'Identifiant Stripe invalide';end if;
 update mecascope_interne.auto_human_commandes
 set statut='payee',stripe_payment_intent_id=p_intent,payee_le=coalesce(payee_le,now())
 where id=p_commande and recherche_humaine_id=p_human and utilisateur=p_utilisateur
  and stripe_session_id=p_session and montant_centimes=p_montant and devise='eur'
  and statut in ('en_attente','payee')
  and (stripe_payment_intent_id is null or stripe_payment_intent_id=p_intent);
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_human_attacher_session(p_commande uuid, p_utilisateur uuid, p_session text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_session !~ '^cs_live_[A-Za-z0-9_]+$' then raise exception 'Session Stripe invalide';end if;
 update mecascope_interne.auto_human_commandes set stripe_session_id=p_session
 where id=p_commande and utilisateur=p_utilisateur and statut='en_attente'
  and (stripe_session_id is null or stripe_session_id=p_session);
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_human_marquer_remboursement(p_commande uuid, p_intent text, p_montant integer, p_rembourse integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_rembourse<p_montant or p_intent !~ '^pi_[A-Za-z0-9_]+$'
 then raise exception 'Remboursement intégral non validé';end if;
 update mecascope_interne.auto_human_commandes set statut='remboursee'
 where id=p_commande and stripe_payment_intent_id=p_intent and montant_centimes=p_montant
  and statut in ('payee','remboursee');
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_express_preparer_commande(p_human uuid, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h record; cmd record;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 select * into h from mecascope_interne.auto_recherches_humaines
 where id=p_human and utilisateur=p_user and statut in ('a_traiter','en_cours') for update;
 if not found or h.express_option not in ('24h','48h')
 then raise exception 'Express non éligible sur ce dossier';end if;
 insert into mecascope_interne.auto_human_express_commandes(recherche_humaine_id,utilisateur,express_option,montant_centimes)
 values(h.id,p_user,h.express_option,h.express_centimes)
 on conflict (recherche_humaine_id) do nothing;
 select * into cmd from mecascope_interne.auto_human_express_commandes where recherche_humaine_id=h.id;
 if cmd.express_option<>h.express_option or cmd.montant_centimes<>h.express_centimes
 or cmd.statut not in ('en_attente','payee') then raise exception 'Express modifié ou facture verrouillée';end if;
 return jsonb_build_object('commande_id',cmd.id,'human_id',h.id,'montant_centimes',cmd.montant_centimes,
 'deja_paye',cmd.statut='payee','stripe_session_id',cmd.stripe_session_id,'checkout_revision',cmd.checkout_revision);
end $function$;

CREATE OR REPLACE FUNCTION public.meca_express_attacher_session(p_commande uuid, p_user uuid, p_session text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_session !~ '^cs_live_[A-Za-z0-9_]+$' then raise exception 'Session Stripe invalide';end if;
 update mecascope_interne.auto_human_express_commandes set stripe_session_id=p_session
 where id=p_commande and utilisateur=p_user and statut='en_attente'
 and (stripe_session_id is null or stripe_session_id=p_session);
 get diagnostics n=row_count; return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_human_preparer_commande(p_human uuid, p_utilisateur uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h record; offer record; cmd record; credit record;
 price integer; gross integer; discount integer:=0;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 select * into h from mecascope_interne.auto_recherches_humaines
 where id=p_human and utilisateur=p_utilisateur and statut='piece_trouvee' for update;
 if not found then raise exception 'Recherche ou résultat non confirmé';end if;
 select * into offer from mecascope_interne.auto_human_offres
 where recherche_humaine_id=h.id and verifie_le>=now()-interval '48 hours';
 if not found then raise exception 'Disponibilité fournisseur à actualiser';end if;
 gross:=h.montant_centimes+case when offer.reservation_confirmee then 500 else 0 end;
 select c.montant_centimes into discount
 from mecascope_interne.auto_commandes c
 where c.recherche_id=h.recherche_id and c.utilisateur=p_utilisateur
 and c.statut='payee' and c.montant_centimes in (490,990,1990)
 and not exists(
  select 1 from mecascope_interne.auto_reclamations d
  where d.recherche_id=c.recherche_id
   and d.type_demande<>'credit_humain'
   and d.statut in ('acceptee','remboursement_a_effectuer','remboursement_en_cours','remboursee')
 )
 limit 1;
 discount:=coalesce(discount,0);
 select d.id into credit from mecascope_interne.auto_reclamations d
 where d.recherche_id=h.recherche_id and d.utilisateur=p_utilisateur
 and d.type_demande='credit_humain' and d.statut='acceptee'
 and d.montant_paye_centimes=discount limit 1;
 price:=gross-discount;
 if price<500 then raise exception 'Montant de la prestation incorrect';end if;
 insert into mecascope_interne.auto_human_commandes(
 recherche_humaine_id,utilisateur,montant_centimes,reduction_auto_centimes,reclamation_credit_id
 ) values(h.id,p_utilisateur,price,discount,case when discount>0 then credit.id else null end)
 on conflict(recherche_humaine_id) do nothing;
 select * into cmd from mecascope_interne.auto_human_commandes where recherche_humaine_id=h.id;
 if cmd.statut='en_attente' and cmd.stripe_session_id is null
 and (cmd.montant_centimes<>price or cmd.reduction_auto_centimes<>discount) then
  update mecascope_interne.auto_human_commandes
  set montant_centimes=price,reduction_auto_centimes=discount,reclamation_credit_id=credit.id
  where id=cmd.id and statut='en_attente' and stripe_session_id is null;
  select * into cmd from mecascope_interne.auto_human_commandes where id=cmd.id;
 end if;
 if cmd.montant_centimes<>price or cmd.reduction_auto_centimes<>discount
   or cmd.statut not in ('en_attente','payee')
 then raise exception 'Montant modifié, paiement à réviser avec Mécascope';end if;
 return jsonb_build_object('commande_id',cmd.id,'montant_centimes',cmd.montant_centimes,
 'montant_initial_centimes',gross,'credit_valide_centimes',discount,
 'deja_paye',cmd.statut='payee','stripe_session_id',cmd.stripe_session_id,'checkout_revision',cmd.checkout_revision,
 'human_id',h.id);
end $function$;

CREATE OR REPLACE FUNCTION public.meca_express_confirmer_paiement(p_commande uuid, p_human uuid, p_utilisateur uuid, p_session text, p_intent text, p_montant integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_session !~ '^cs_live_[A-Za-z0-9_]+$' or p_intent !~ '^pi_[A-Za-z0-9_]+$' then raise exception 'Stripe invalide';end if;
 update mecascope_interne.auto_human_express_commandes
 set statut='payee',stripe_payment_intent_id=p_intent,payee_le=coalesce(payee_le,now()),
 echeance_le=coalesce(echeance_le,now()+case when express_option='24h' then interval '24 hours' else interval '48 hours' end)
 where id=p_commande and recherche_humaine_id=p_human and utilisateur=p_utilisateur
 and stripe_session_id=p_session and montant_centimes=p_montant and statut in ('en_attente','payee')
 and (stripe_payment_intent_id is null or stripe_payment_intent_id=p_intent);
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_express_marquer_remboursement(p_commande uuid, p_intent text, p_montant integer, p_rembourse integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role' then
 raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_montant not in (2000,5000) or p_rembourse<p_montant or p_intent !~ '^pi_[A-Za-z0-9_]+$'
 then raise exception 'Remboursement incorrect';end if;
 update mecascope_interne.auto_human_express_commandes set statut='remboursee'
 where id=p_commande and stripe_payment_intent_id=p_intent and montant_centimes=p_montant
 and statut in ('payee','remboursement_necessaire','remboursement_en_cours','remboursee');
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_express_marquer_remboursement_en_cours(p_commande uuid, p_intent text, p_montant integer, p_refund text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_refund !~ '^re_[A-Za-z0-9_]+$' or p_intent !~ '^pi_[A-Za-z0-9_]+$'
 or p_montant not in (2000,5000) then raise exception 'Stripe remboursement incorrect';end if;
 update mecascope_interne.auto_human_express_commandes
 set statut=case when statut='remboursee' then 'remboursee' else 'remboursement_en_cours' end,
 stripe_refund_id=p_refund
 where id=p_commande and stripe_payment_intent_id=p_intent and montant_centimes=p_montant
 and statut in ('remboursement_necessaire','remboursement_en_cours','remboursee')
 and (stripe_refund_id is null or stripe_refund_id=p_refund);
 get diagnostics n=row_count;
 return n=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_panier_confirmer(p_panier uuid, p_commande uuid, p_recherche uuid, p_utilisateur uuid, p_session text, p_intent text, p_total integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE pan record; n integer; c integer;
BEGIN
 IF coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 THEN RAISE EXCEPTION 'Accès serveur uniquement' USING errcode='42501';END IF;
 IF p_intent !~ '^pi_[A-Za-z0-9_]+$' OR p_session !~ '^cs_live_[A-Za-z0-9_]+$' THEN RAISE EXCEPTION 'Identifiants Stripe invalides';END IF;
 SELECT * INTO pan FROM mecascope_interne.auto_paniers WHERE id=p_panier AND utilisateur=p_utilisateur
 AND recherche_parent=p_recherche AND commande_principale=p_commande AND stripe_session_id=p_session FOR UPDATE;
 IF NOT FOUND OR pan.montant_total_centimes<>p_total OR pan.statut NOT IN ('en_attente','payee') THEN RETURN false;END IF;
 SELECT count(*) INTO n FROM mecascope_interne.auto_complements WHERE recherche_parent=p_recherche AND utilisateur=p_utilisateur AND statut IN ('reservee','payee');
 IF n<>pan.nombre_complements THEN RETURN false;END IF;
 UPDATE mecascope_interne.auto_commandes SET statut='payee',payee_le=coalesce(payee_le,now()),
 stripe_payment_intent_id=p_intent WHERE id=p_commande AND recherche_id=p_recherche AND utilisateur=p_utilisateur
 AND stripe_session_id=p_session AND montant_centimes=pan.montant_base_centimes AND statut IN ('en_attente','payee')
 AND (stripe_payment_intent_id IS NULL OR stripe_payment_intent_id=p_intent);
 GET DIAGNOSTICS c=ROW_COUNT;IF c<>1 THEN RETURN false;END IF;
 UPDATE mecascope_interne.auto_complements SET statut='payee',payee_le=coalesce(payee_le,now())
 WHERE recherche_parent=p_recherche AND utilisateur=p_utilisateur AND statut IN ('reservee','payee');
 UPDATE mecascope_interne.auto_paniers SET statut='payee',payee_le=coalesce(payee_le,now()),stripe_payment_intent_id=p_intent
 WHERE id=p_panier AND statut IN ('en_attente','payee');
 RETURN found;
END $function$;

CREATE OR REPLACE FUNCTION public.meca_express_lister_remboursements_echus(p_limite integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare data jsonb;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_limite is null or p_limite<1 or p_limite>50
 then raise exception 'Limite de traitement incorrecte';end if;
 with eligible as (
  select e.id
  from mecascope_interne.auto_human_express_commandes e
  join mecascope_interne.auto_recherches_humaines h on h.id=e.recherche_humaine_id
  where e.statut in ('payee','remboursement_necessaire','remboursement_en_cours')
   and e.echeance_le<=now() and e.echeance_le is not null
   and e.stripe_payment_intent_id~'^pi_[A-Za-z0-9_]+$'
   and e.payee_le is not null
   and (h.validee_le is null or h.validee_le>e.echeance_le)
  order by e.echeance_le asc limit p_limite for update of e skip locked
 ), marked as (
  update mecascope_interne.auto_human_express_commandes e
  set statut=case when e.statut='payee' then 'remboursement_necessaire' else e.statut end
  from eligible f where e.id=f.id
  returning e.id,e.stripe_payment_intent_id,e.montant_centimes,e.echeance_le,e.stripe_refund_id,e.statut
 )
 select coalesce(jsonb_agg(jsonb_build_object(
 'commande_id',id,'payment_intent_id',stripe_payment_intent_id,
 'montant_centimes',montant_centimes,'echeance_le',echeance_le,
 'refund_id',stripe_refund_id,'statut',statut)),'[]'::jsonb)
 into data from marked;
 return data;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_panier_rembourser(p_panier uuid, p_intent text, p_total integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE pan record;
BEGIN
 IF coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 THEN RAISE EXCEPTION 'Accès serveur uniquement' USING errcode='42501';END IF;
 SELECT * INTO pan FROM mecascope_interne.auto_paniers WHERE id=p_panier AND stripe_payment_intent_id=p_intent
 AND montant_total_centimes=p_total AND statut IN ('payee','remboursee') FOR UPDATE;
 IF NOT FOUND THEN RETURN false;END IF;
 UPDATE mecascope_interne.auto_commandes SET statut='remboursee' WHERE id=pan.commande_principale AND statut IN ('payee','remboursee');
 UPDATE mecascope_interne.auto_complements SET statut='remboursee' WHERE recherche_parent=pan.recherche_parent AND statut IN ('payee','remboursee');
 UPDATE mecascope_interne.auto_paniers SET statut='remboursee' WHERE id=p_panier;
 RETURN true;
END $function$;

REVOKE ALL ON FUNCTION public.meca_auto_panier_confirmer(uuid,uuid,uuid,uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meca_auto_panier_confirmer(uuid,uuid,uuid,uuid,text,text,integer) TO service_role;
REVOKE ALL ON FUNCTION public.meca_auto_panier_rembourser(uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meca_auto_panier_rembourser(uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.meca_auto_session_paiement_attente(p_recherche uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
DECLARE cmd record; pan record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Session visiteur requise' USING errcode='42501';END IF;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes WHERE recherche_id=p_recherche AND utilisateur=auth.uid();
 IF NOT FOUND THEN RETURN '{}'::jsonb;END IF;
 IF cmd.statut='payee' THEN RETURN jsonb_build_object('deja_paye',true);END IF;
 IF cmd.statut<>'en_attente' THEN RETURN '{}'::jsonb;END IF;
 SELECT id,montant_total_centimes INTO pan FROM mecascope_interne.auto_paniers
 WHERE commande_principale=cmd.id AND stripe_session_id=cmd.stripe_session_id AND statut='en_attente';
 RETURN jsonb_build_object('session_id',cmd.stripe_session_id,'commande_id',cmd.id,
 'panier_id',pan.id,'montant_centimes',coalesce(pan.montant_total_centimes,cmd.montant_centimes));
END $body$;
REVOKE ALL ON FUNCTION public.meca_auto_session_paiement_attente(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.meca_auto_session_paiement_attente(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.meca_auto_reinitialiser_session_expiree(p_commande uuid,p_session text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
BEGIN
 IF coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 THEN RAISE EXCEPTION 'Accès serveur uniquement' USING errcode='42501';END IF;
 IF p_session !~ '^cs_live_[A-Za-z0-9_]+$' THEN RAISE EXCEPTION 'Session Stripe invalide';END IF;
 -- Même ordre de verrouillage que la notification de paiement groupé.
 PERFORM 1 FROM mecascope_interne.auto_paniers WHERE commande_principale=p_commande
  AND statut='en_attente' AND stripe_session_id=p_session FOR UPDATE;
 UPDATE mecascope_interne.auto_commandes SET stripe_session_id=NULL,checkout_revision=checkout_revision+1
 WHERE id=p_commande AND stripe_session_id=p_session AND statut='en_attente' AND stripe_payment_intent_id IS NULL;
 IF NOT FOUND THEN RETURN false;END IF;
 UPDATE mecascope_interne.auto_paniers SET stripe_session_id=NULL WHERE commande_principale=p_commande
 AND statut='en_attente' AND stripe_session_id=p_session AND stripe_payment_intent_id IS NULL;
 DELETE FROM mecascope_interne.auto_coordonnees_paiement WHERE commande_id=p_commande AND stripe_session_id=p_session;
 RETURN true;
END $body$;
REVOKE ALL ON FUNCTION public.meca_auto_reinitialiser_session_expiree(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meca_auto_reinitialiser_session_expiree(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.meca_auto_preparer_commande(p_recherche uuid, p_utilisateur uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rec record; amount integer; minimum integer; max_count integer; quantity integer;
 cmd record;
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_utilisateur THEN
  RAISE EXCEPTION 'Recherche inaccessible' USING errcode='42501';
 END IF;
 SELECT * INTO rec FROM mecascope_interne.recherches_autonomes
 WHERE id=p_recherche AND utilisateur=auth.uid() AND statut='terminee' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Recherche absente ou incomplète'; END IF;
 amount:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 990 ELSE 490 END;
 minimum:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END;
 max_count:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 10 ELSE 3 END;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes
 WHERE recherche_id=p_recherche AND utilisateur=auth.uid();
 IF cmd.statut='payee' THEN RETURN jsonb_build_object('deja_paye',true,'commande_id',cmd.id); END IF;
 SELECT count(*) INTO quantity FROM (
   SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rec.resultats->'pistes')='array'
    THEN rec.resultats->'pistes' ELSE '[]'::jsonb END) p
   WHERE (p->>'pertinence_etoiles') ~ '^[1-5]$'
    AND (p->>'pertinence_etoiles')::integer>=minimum
    AND (p->>'url') ~* '^https?://[^/]+'
    AND coalesce(p->>'stock_declare','inconnue')<>'annonce_indisponible'
    AND mecascope_interne.auto_oem_admissible(rec.criteres,rec.resultats,p)
   LIMIT max_count
 ) qualified;
 IF quantity<1 THEN RAISE EXCEPTION 'Aucun lien documentaire disponible pour cette formule'; END IF;
 INSERT INTO mecascope_interne.auto_commandes(recherche_id,utilisateur,montant_centimes)
 VALUES(p_recherche,auth.uid(),amount)
 ON CONFLICT(recherche_id,utilisateur) DO NOTHING;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes
 WHERE recherche_id=p_recherche AND utilisateur=auth.uid();
 IF cmd.statut='payee' THEN RETURN jsonb_build_object('deja_paye',true,'commande_id',cmd.id); END IF;
 IF cmd.montant_centimes<>amount THEN RAISE EXCEPTION 'Montant de commande incohérent'; END IF;
 IF cmd.statut<>'en_attente' THEN RAISE EXCEPTION 'Commande indisponible'; END IF;
 RETURN jsonb_build_object('deja_paye',false,'commande_id',cmd.id,
 'montant_centimes',amount,'devise','eur','nombre_liens',quantity,'checkout_revision',cmd.checkout_revision,'stripe_session_id',cmd.stripe_session_id);
END $function$;

CREATE OR REPLACE FUNCTION public.meca_human_reinitialiser_session_expiree(
 p_service text,p_commande uuid,p_utilisateur uuid,p_session text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
BEGIN
 IF coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 THEN RAISE EXCEPTION 'Accès serveur uniquement' USING errcode='42501';END IF;
 IF p_session !~ '^cs_live_[A-Za-z0-9_]+$' THEN RAISE EXCEPTION 'Session Stripe invalide';END IF;
 IF p_service='mecascope_human_2' THEN
  UPDATE mecascope_interne.auto_human_commandes SET stripe_session_id=NULL,checkout_revision=checkout_revision+1
   WHERE id=p_commande AND utilisateur=p_utilisateur AND stripe_session_id=p_session AND statut='en_attente' AND stripe_payment_intent_id IS NULL;
 ELSIF p_service='mecascope_express_2' THEN
  UPDATE mecascope_interne.auto_human_express_commandes SET stripe_session_id=NULL,checkout_revision=checkout_revision+1
   WHERE id=p_commande AND utilisateur=p_utilisateur AND stripe_session_id=p_session AND statut='en_attente' AND stripe_payment_intent_id IS NULL;
 ELSE RETURN false;END IF;
 RETURN found;
END $body$;
REVOKE ALL ON FUNCTION public.meca_human_reinitialiser_session_expiree(text,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meca_human_reinitialiser_session_expiree(text,uuid,uuid,text) TO service_role;
