-- PostgREST sur PostgreSQL 17 expose le rôle dans le JWT JSON.
-- Conserver les privilèges existants et la vérification service_role.
CREATE OR REPLACE FUNCTION public.meca_auto_enregistrer_intent(p_commande uuid, p_recherche uuid, p_utilisateur uuid, p_session text, p_intent text, p_montant integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cnt integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_intent !~ '^pi_[A-Za-z0-9_]+$' or p_session !~ '^cs_live_[A-Za-z0-9_]+$'
 then raise exception 'Identifiant Stripe invalide';end if;
 update mecascope_interne.auto_commandes
 set stripe_payment_intent_id=p_intent,statut='payee',payee_le=coalesce(payee_le,now())
 where id=p_commande and recherche_id=p_recherche and utilisateur=p_utilisateur
  and stripe_session_id=p_session and montant_centimes=p_montant and devise='eur'
  and statut in ('en_attente','payee')
  and (stripe_payment_intent_id is null or stripe_payment_intent_id=p_intent);
 get diagnostics cnt=row_count;
 return cnt=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_marquer_remboursement(p_commande uuid, p_intent text, p_montant integer, p_rembourse integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cnt integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_intent !~ '^pi_[A-Za-z0-9_]+$' or p_montant not in (490,990,1990)
  or p_rembourse<p_montant then raise exception 'Remboursement intégral non confirmé';end if;
 update mecascope_interne.auto_commandes set statut='remboursee'
 where id=p_commande and stripe_payment_intent_id=p_intent
  and montant_centimes=p_montant and statut in ('payee','remboursee');
 get diagnostics cnt=row_count;
 return cnt=1;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_synchroniser_remboursement_reclamation(p_intent text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')<>'service_role'
 then raise exception 'Accès serveur uniquement' using errcode='42501';end if;
 if p_intent !~ '^pi_[A-Za-z0-9_]+$' then raise exception 'Paiement incorrect';end if;
 update mecascope_interne.auto_reclamations d
 set statut='remboursee',horodatage_remboursement=now(),modifie_le=now()
 from mecascope_interne.auto_commandes c
 where c.recherche_id=d.recherche_id and c.utilisateur=d.utilisateur
  and c.statut='remboursee' and c.stripe_payment_intent_id=p_intent
  and d.type_demande in ('remboursement_commercial','droit_consommateur')
  and d.statut in ('remboursement_a_effectuer','remboursement_en_cours','remboursee');
 get diagnostics n=row_count;
 return n>=0;
end $function$;

