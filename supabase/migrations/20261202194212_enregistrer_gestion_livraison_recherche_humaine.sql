-- La recherche humaine et le souhait de livraison sont enregistrés dans la même transaction.
CREATE OR REPLACE FUNCTION public.meca_auto_demande_humaine_livraison(
 p_recherche uuid, p_criteres jsonb, p_formule text, p_telephone text,
 p_consentement boolean, p_express text, p_reservation boolean, p_livraison boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path TO ''
AS $fn$
DECLARE v_id uuid; v_resultat jsonb; v_enregistre boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Session utilisateur requise' USING errcode='42501'; END IF;
 IF (p_recherche IS NULL)=(p_criteres IS NULL) THEN
  RAISE EXCEPTION 'Indiquez une recherche existante ou les critères de la demande directe' USING errcode='22023';
 END IF;
 IF p_recherche IS NULL THEN
  v_resultat:=public.meca_human_creer_sans_recherche_auto(p_criteres,p_formule,p_telephone,p_consentement,p_express,p_reservation);
  v_id:=(v_resultat->>'recherche_id')::uuid;
 ELSE
  v_id:=p_recherche;
  v_resultat:=jsonb_build_object('recherche_id',v_id,'choix',
   public.meca_auto_choisir_recherche_humaine_avec_telephone(v_id,p_formule,p_consentement,p_express,p_reservation,p_telephone));
 END IF;
 IF p_livraison IS NOT NULL THEN
  v_enregistre:=public.meca_auto_souhait_livraison(v_id,p_livraison);
  IF v_enregistre IS NOT TRUE THEN
   RAISE EXCEPTION 'Impossible de modifier l’option de livraison : le dossier n’est plus à traiter' USING errcode='22023';
  END IF;
 END IF;
 RETURN v_resultat||jsonb_build_object('livraison',jsonb_build_object(
  'demandee',p_livraison IS TRUE,'montant_centimes',CASE WHEN p_livraison IS TRUE THEN 2000 ELSE 0 END,
  'devis_separe',true,'paiement_automatique',false));
END;
$fn$;
REVOKE ALL ON FUNCTION public.meca_auto_demande_humaine_livraison(uuid,jsonb,text,text,boolean,text,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.meca_auto_demande_humaine_livraison(uuid,jsonb,text,text,boolean,text,boolean,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_recherches_humaines(p_limite integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.meca_admins a where a.user_id=auth.uid())
  or exists(select 1 from mecascope_interne.administrateurs a where a.utilisateur=auth.uid())
 ) then raise exception 'Accès administrateur requis' using errcode='42501';end if;
 select coalesce(jsonb_agg(x.val order by x.cree_le desc),'[]'::jsonb) into result from (
  select h.cree_le,jsonb_build_object(
   'id',h.id,'recherche_id',h.recherche_id,'formule',h.formule,'montant_centimes',h.montant_centimes,
   'express_option',h.express_option,'express_centimes',h.express_centimes,
   'reservation_24h',h.reservation_24h,'reservation_centimes',h.reservation_centimes,
   'livraison_gestion_souhaitee',coalesce(h.instructions->'livraison_gestion_souhaitee'='true'::jsonb,false),
   'livraison_gestion_prix_centimes',case when h.instructions->'livraison_gestion_souhaitee'='true'::jsonb then 2000 else 0 end,
   'statut',h.statut,'cree_le',h.cree_le,'criteres',r.criteres
  ) val from mecascope_interne.auto_recherches_humaines h
  join mecascope_interne.recherches_autonomes r on r.id=h.recherche_id
  order by h.cree_le desc limit greatest(1,least(coalesce(p_limite,100),150))
 ) x;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_statut_recherche_humaine(p_recherche uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h record; offer record; cmd record; credit integer:=0;
begin
 if auth.uid() is null then raise exception 'Connexion requise' using errcode='42501';end if;
 select * into h from mecascope_interne.auto_recherches_humaines
 where recherche_id=p_recherche and utilisateur=auth.uid();
 if not found then return null;end if;
 select reservation_confirmee into offer from mecascope_interne.auto_human_offres
 where recherche_humaine_id=h.id;
 select statut,montant_centimes into cmd from mecascope_interne.auto_human_commandes
 where recherche_humaine_id=h.id;
 select coalesce(max(ac.montant_centimes),0) into credit
 from mecascope_interne.auto_commandes ac
 where ac.recherche_id=h.recherche_id and ac.utilisateur=auth.uid()
 and ac.statut='payee' and ac.montant_centimes in (490,990,1990)
 and not exists (
  select 1 from mecascope_interne.auto_reclamations d
  where d.recherche_id=ac.recherche_id and d.type_demande<>'credit_humain'
  and d.statut in ('acceptee','remboursement_a_effectuer','remboursement_en_cours','remboursee')
 );
 
 return jsonb_build_object(
 'id',h.id,'formule',h.formule,'statut',h.statut,'montant_centimes',h.montant_centimes,
 'express_option',h.express_option,'express_centimes',h.express_centimes,
 'reservation_24h',h.reservation_24h,'reservation_centimes',h.reservation_centimes,
 'livraison_gestion_souhaitee',coalesce(h.instructions->'livraison_gestion_souhaitee'='true'::jsonb,false),
 'resultat_valide',offer is not null,'reservation_confirmee',coalesce(offer.reservation_confirmee,false),
 'paiement_exigible',h.statut='piece_trouvee' and (cmd.statut is null or cmd.statut='en_attente'),
 'paiement_confirme',coalesce(cmd.statut='payee',false),
 'paiement_rembourse',coalesce(cmd.statut='remboursee',false),
 'credit_approuve_centimes',case when h.statut='piece_trouvee' then credit else 0 end,
 'credit_potentiel_centimes',credit,
 'montant_a_payer_centimes',case when offer is not null then coalesce(cmd.montant_centimes,h.montant_centimes+case when offer.reservation_confirmee then 500 else 0 end-credit) else null end,
 'paiement_express_active',false
 );
end $function$;
