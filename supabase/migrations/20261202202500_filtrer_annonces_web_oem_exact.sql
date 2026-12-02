-- Même filtre OEM pour l’aperçu, le panier, la commande et la livraison des nouveaux résultats.
CREATE OR REPLACE FUNCTION mecascope_interne.auto_oem_admissible(criteres jsonb, rapport jsonb, piste jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
 SELECT CASE
  WHEN coalesce(criteres->>'acceptCompatible','non')='oui'
    OR regexp_replace(upper(coalesce(criteres->>'ref','')),'[^A-Z0-9]','','g')=''
  THEN true
  ELSE coalesce(rapport->>'moteur_revision'='auto2-oem-exact-v1'
    AND piste->'oem_exact_annonce'->>'emplacement' IN ('titre_annonce','reference_annonce')
    AND piste->'oem_exact_annonce'->>'reference'=regexp_replace(upper(coalesce(criteres->>'ref','')),'[^A-Z0-9]','','g'),false)
 END;
$$;
REVOKE ALL ON FUNCTION mecascope_interne.auto_oem_admissible(jsonb,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.meca_auto_recherche_finaliser(p_id uuid, p_utilisateur uuid, p_statut text, p_resultats jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid; trusted boolean;
BEGIN
 trusted:=coalesce(auth.jwt()->>'role',nullif(current_setting('request.jwt.claim.role',true),''),'')='service_role';
 v_uid:=CASE WHEN trusted THEN p_utilisateur ELSE auth.uid() END;
 IF v_uid IS NULL OR v_uid IS DISTINCT FROM p_utilisateur THEN
   RAISE EXCEPTION 'Session ou dossier inaccessible' USING errcode='42501';
 END IF;
 IF p_statut NOT IN ('terminee','erreur') OR p_resultats IS NULL
   OR jsonb_typeof(p_resultats)<>'object'
   OR length(p_resultats::text)>500000 THEN
   RAISE EXCEPTION 'Enregistrement invalide';
 END IF;
 UPDATE mecascope_interne.recherches_autonomes
 SET statut=p_statut,resultats=CASE WHEN trusted THEN p_resultats ELSE p_resultats-'moteur_revision' END,modifie_le=now()
 WHERE id=p_id AND utilisateur=v_uid AND statut='en_cours';
 RETURN found;
END $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_recherche_apercu(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rec record; result jsonb; doc jsonb; charged record;
 n integer; amount integer; minimum integer; max_count integer; available_count integer;
 priced integer; exact_count integer; strict_ref text; legacy_paid boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Connexion requise' USING errcode='42501'; END IF;
 SELECT * INTO rec FROM mecascope_interne.recherches_autonomes
 WHERE id=p_id AND utilisateur=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Recherche inaccessible' USING errcode='42501'; END IF;
 result:=coalesce(rec.resultats,'{}'::jsonb);
 doc:=coalesce(result->'preuves_automatiques','{}'::jsonb);
 n:=jsonb_array_length(CASE WHEN jsonb_typeof(result->'pistes')='array'
 THEN result->'pistes' ELSE '[]'::jsonb END);
 amount:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 990 ELSE 490 END;
 minimum:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END;
 max_count:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 10 ELSE 3 END;
 SELECT statut,montant_centimes INTO charged FROM mecascope_interne.auto_commandes
 WHERE recherche_id=p_id AND utilisateur=auth.uid();
 legacy_paid:=coalesce(charged.statut='payee',false) AND coalesce(result->>'moteur_revision','')<>'auto2-oem-exact-v1';
 strict_ref:=CASE WHEN coalesce(rec.criteres->>'acceptCompatible','non')<>'oui'
   THEN nullif(regexp_replace(upper(coalesce(rec.criteres->>'ref','')),'[^A-Z0-9]','','g'),'') END;
 SELECT count(*),count(*) FILTER (WHERE p->'preuves'->>'prix_annonce_eur' IS NOT NULL),
  count(*) FILTER (WHERE p->'oem_exact_annonce'->>'reference'=strict_ref)
 INTO available_count,priced,exact_count FROM (
   SELECT p FROM jsonb_array_elements(CASE WHEN jsonb_typeof(result->'pistes')='array'
   THEN result->'pistes' ELSE '[]'::jsonb END) p
   WHERE (p->>'pertinence_etoiles') ~ '^[1-5]$'
   AND (p->>'pertinence_etoiles')::integer>=minimum
   AND (p->>'url') ~* '^https?://[^/]+'
   AND coalesce(p->>'stock_declare','inconnue')<>'annonce_indisponible'
   AND (legacy_paid OR mecascope_interne.auto_oem_admissible(rec.criteres,result,p))
   ORDER BY (p->>'pertinence_etoiles')::integer DESC
   LIMIT max_count
 ) qualified;
 RETURN jsonb_build_object(
 'id',rec.id,'statut',rec.statut,'date_recherche',rec.cree_le,
 'nombre_pistes',n,'nombre_cibles',available_count,
 'reference_stricte',strict_ref,'type_vehicule',rec.criteres->>'vehicleType',
 'references_exactes_retenues',exact_count,'prix_releves_retenus',priced,
 'variantes_a_confirmer',coalesce((result->>'variantes_a_confirmer')::boolean,true),
 'message',CASE
   WHEN rec.statut='terminee' AND available_count=0 AND strict_ref IS NOT NULL
    THEN 'Aucune annonce admissible ne mentionne clairement la référence OEM exacte. Aucun paiement demandé.'
   WHEN rec.statut='terminee' AND available_count=0 THEN 'Aucune annonce admissible. Aucun paiement demandé.'
   ELSE coalesce(result->>'message','Recherche en cours') END,
 'sources',coalesce(result->'sources','[]'::jsonb),
 'prix_min_eur',result->'prix_min_eur','prix_max_eur',result->'prix_max_eur',
 'preuves_synthese',jsonb_build_object(
  'prix_releves_a_confirmer',coalesce((doc->>'prix_releves_a_confirmer')::integer,0),
  'pages_fournisseurs_consultees',coalesce((doc->>'pages_fournisseurs_consultees')::integer,0),
  'stock_declare',coalesce((doc->>'stock_declare')::integer,0),
  'stock_inconnu',coalesce((doc->>'stock_inconnu')::integer,0),
  'annonces_indisponibles',coalesce((doc->>'annonces_indisponibles')::integer,0),
  'references_mentionnees',coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(doc->'references_oem_citees')='array'
  THEN doc->'references_oem_citees' ELSE '[]'::jsonb END),0)
  +coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(doc->'referents_documentaires')='array'
  THEN doc->'referents_documentaires' ELSE '[]'::jsonb END),0),
  'stock_confirme_automatiquement',false),
 'offre_verifiee',false,
 'paiement_confirme',coalesce(charged.statut='payee',false),
 'paiement_rembourse',coalesce(charged.statut='remboursee',false),
 'prix_prestation_eur',amount/100.0,
 'annonces_eligibles','[]'::jsonb,
 'liens_disponibles',available_count,
 'liens_selectionnes','[]'::jsonb,
 'limite_liens',max_count,
 'selection_requise',false,
 'selection_complete',available_count>0,
 'paiement_documentaire',rec.statut='terminee' AND available_count>0,
 'classement_avertissement','Ces liens sont des pistes documentaires, sans garantie de stock ou de compatibilité.'
 );
END $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_apercu_pistes(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_criteres jsonb; v_resultat jsonb; v_pistes jsonb; legacy_paid boolean;
begin
 if auth.uid() is null then raise exception 'Session requise' using errcode='42501';end if;
 select criteres,resultats into v_criteres,v_resultat
 from mecascope_interne.recherches_autonomes
 where id=p_id and utilisateur=auth.uid();
 if not found then raise exception 'Recherche inaccessible' using errcode='42501';end if;
 select exists(select 1 from mecascope_interne.auto_commandes
  where recherche_id=p_id and utilisateur=auth.uid() and statut='payee')
  and coalesce(v_resultat->>'moteur_revision','')<>'auto2-oem-exact-v1' into legacy_paid;
 select coalesce(jsonb_agg(jsonb_build_object(
   'numero',ord,
   'piece',left(coalesce(nullif(x->>'intitule_piece',''),'Désignation de l’annonce non indiquée'),150),
   'designation_annonce',left(coalesce(nullif(x->>'intitule_piece',''),'Désignation de l’annonce non indiquée'),150),
   'equivalence_documentaire',left(coalesce(nullif(x->>'equivalence_documentaire',''),'À vérifier'),150),
   'composant_seul',coalesce((x->>'composant_seul')::boolean,false),
   'pays_annonce',left(coalesce(nullif(x->>'pays_annonce',''),'Non indiqué'),85),
   'pays_source',left(coalesce(nullif(x->>'pays_source',''),'Pays non confirmé'),125),
   'lien_annonce_masque',true,
   'vehicule',left(concat_ws(' ',v_criteres->>'brand',v_criteres->>'model',v_criteres->>'year'),170),
   'motorisation',left(coalesce(nullif(v_criteres->>'engine',''),'Non précisée'),120),
   'transmission',left(coalesce(nullif(v_criteres->>'gearbox',''),'Non précisée'),120),
   'references_annonce',CASE WHEN x->'oem_exact_annonce'->>'reference' IS NOT NULL
   THEN jsonb_build_array(x->'oem_exact_annonce'->>'reference') ELSE coalesce((
      select jsonb_agg(left(e->>'reference',36))
      from jsonb_array_elements(case when jsonb_typeof(x->'preuves'->'references_oem')='array'
        then x->'preuves'->'references_oem' else '[]'::jsonb end) e
      where (e->>'reference') is not null
   ),'[]'::jsonb) END,
   'qualite_etoiles',least(5,greatest(1,case when (x->>'pertinence_etoiles') ~ '^[1-5]$' then (x->>'pertinence_etoiles')::integer else 1 end)),
   'qualite_description',left(coalesce(x->>'pertinence_label','Correspondance documentaire à confirmer'),140),
   'points_a_verifier',coalesce((select jsonb_agg(left(z.value,145)) from jsonb_array_elements_text(case when jsonb_typeof(x->'points_a_verifier')='array' then x->'points_a_verifier' else '[]'::jsonb end) z(value)), '[]'::jsonb),
   'prix_indicatif_eur',case when coalesce(x->'preuves'->>'prix_annonce_eur','') ~ '^[0-9]{1,7}([.][0-9]{1,2})?$'
       then (x->'preuves'->>'prix_annonce_eur')::numeric else null end,
   'prix_statut',coalesce(x->'preuves'->>'prix_statut','non_verifiable_depuis_extrait'),
   'disponibilite',coalesce(x->'preuves'->>'disponibilite','inconnue'),
   'telephone_repere',coalesce((x->>'extrait') ~ '(\+?[0-9][0-9 .()/-]{8,}[0-9])',false),
   'email_repere',coalesce((x->>'extrait') ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}',false),
   'telephone_masque',true,
   'email_masque',true,
   'fournisseur_masque',true,
   'lien_masque',true
 ) order by ord),'[]'::jsonb) into v_pistes
 from jsonb_array_elements(case when jsonb_typeof(v_resultat->'pistes')='array' then v_resultat->'pistes' else '[]'::jsonb end) with ordinality as p(x,ord)
 where (x->>'url') ~* '^https?://[^/]+'
  and coalesce(x->>'stock_declare','inconnue')<>'annonce_indisponible'
  and (legacy_paid or mecascope_interne.auto_oem_admissible(v_criteres,v_resultat,x));
 return coalesce(v_pistes,'[]'::jsonb);
end $function$;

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
 'montant_centimes',amount,'devise','eur','nombre_liens',quantity);
END $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_resultats_debloques(p_recherche uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cmd record; rec record; offers jsonb; allowance integer; min_stars integer; price_paid integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Connexion requise' USING errcode='42501'; END IF;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes
 WHERE recherche_id=p_recherche AND utilisateur=auth.uid() AND statut='payee';
 IF FOUND THEN
  price_paid:=cmd.montant_centimes;
 ELSE
  SELECT parent.* INTO cmd FROM mecascope_interne.auto_complements extra
  JOIN mecascope_interne.auto_commandes parent ON parent.recherche_id=extra.recherche_parent
    AND parent.utilisateur=extra.utilisateur AND parent.statut='payee'
  JOIN mecascope_interne.auto_paniers panier ON panier.recherche_parent=extra.recherche_parent
    AND panier.statut='payee' AND panier.stripe_payment_intent_id=parent.stripe_payment_intent_id
  WHERE extra.recherche_complement=p_recherche AND extra.utilisateur=auth.uid()
    AND extra.statut='payee' LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('debloque',false,'message','Paiement non confirmé'); END IF;
  price_paid:=300;
 END IF;
 SELECT * INTO rec FROM mecascope_interne.recherches_autonomes
 WHERE id=p_recherche AND utilisateur=auth.uid() AND statut='terminee';
 IF NOT FOUND THEN RETURN jsonb_build_object('debloque',false,'message','Recherche inaccessible'); END IF;
 allowance:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 10 ELSE 3 END;
 min_stars:=CASE WHEN rec.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END;
 SELECT coalesce(jsonb_agg(x.val ORDER BY x.star DESC,x.ord),'[]'::jsonb)
 INTO offers FROM (
  SELECT x.ord, (x.p->>'pertinence_etoiles')::integer star,
   jsonb_build_object(
    'titre',left(coalesce(x.p->>'intitule_piece',x.p->>'titre','Annonce'),180),
    'url',x.p->>'url',
    'domaine',x.p->>'domaine',
    'pays_annonce',coalesce(x.p->>'pays_annonce','Non indiqué'),
    'etoiles',(x.p->>'pertinence_etoiles')::integer,
    'correspondance',coalesce(x.p->>'pertinence_label','Correspondance documentaire'),
    'points_a_verifier',coalesce(x.p->'points_a_verifier','[]'::jsonb),
    'prix_piece_eur',x.p->'preuves'->'prix_annonce_eur',
    'reference_oem',coalesce(x.p->'oem_exact_annonce'->>'reference',x.p->'preuves'->'references_oem'->0->>'reference',''),
    'telephone',coalesce((regexp_match(coalesce(x.p->>'extrait',''),'([+]?[0-9][0-9 .()/-]{8,}[0-9])'))[1],'Non indiqué'),
    'email',coalesce((regexp_match(coalesce(x.p->>'extrait',''),'([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]{2,})'))[1],'Non indiqué')
   ) val
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rec.resultats->'pistes')='array'
   THEN rec.resultats->'pistes' ELSE '[]'::jsonb END) WITH ORDINALITY AS x(p,ord)
  WHERE (x.p->>'pertinence_etoiles') ~ '^[1-5]$'
    AND (x.p->>'pertinence_etoiles')::integer >= min_stars
    AND (x.p->>'url') ~* '^https?://[^/]+'
    AND coalesce(x.p->>'stock_declare','inconnue')<>'annonce_indisponible'
    AND (coalesce(rec.resultats->>'moteur_revision','')<>'auto2-oem-exact-v1'
      OR mecascope_interne.auto_oem_admissible(rec.criteres,rec.resultats,x.p))
  ORDER BY star DESC,x.ord LIMIT allowance
 ) x;
 RETURN jsonb_build_object('debloque',jsonb_array_length(offers)>0,'offres',offers,
 'service_paye_eur',price_paid/100.0,'payee_le',cmd.payee_le,
 'nombre_liens',jsonb_array_length(offers),
 'avertissement','Pistes documentaires issues d’annonces publiques. Le stock, la compatibilité et le prix restent à confirmer auprès du vendeur.');
END $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_panier_ajouter(p_parent uuid, p_complement uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE parent_r record; child_r record; cmd record; n integer; minimum integer; ok_count integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Session visiteur requise' USING errcode='42501';END IF;
 IF p_parent=p_complement THEN RAISE EXCEPTION 'Choisissez une pièce complémentaire différente';END IF;
 PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text),19119);
 SELECT * INTO parent_r FROM mecascope_interne.recherches_autonomes WHERE id=p_parent AND utilisateur=auth.uid() AND statut='terminee' FOR UPDATE;
 SELECT * INTO child_r FROM mecascope_interne.recherches_autonomes WHERE id=p_complement AND utilisateur=auth.uid() AND statut='terminee' FOR UPDATE;
 IF parent_r.id IS NULL OR child_r.id IS NULL THEN RAISE EXCEPTION 'Recherche principale ou complémentaire inaccessible';END IF;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes WHERE recherche_id=p_parent AND utilisateur=auth.uid();
 IF FOUND AND (cmd.statut<>'en_attente' OR cmd.stripe_session_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Le panier est verrouillé dès l’ouverture du paiement';END IF;
 IF EXISTS(SELECT 1 FROM mecascope_interne.auto_paniers WHERE recherche_parent=p_parent AND stripe_session_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Le paiement de ce panier est déjà préparé';END IF;
 IF parent_r.criteres->>'formule_voulue' IS DISTINCT FROM child_r.criteres->>'formule_voulue'
  OR lower(trim(parent_r.criteres->>'brand')) IS DISTINCT FROM lower(trim(child_r.criteres->>'brand'))
  OR lower(trim(parent_r.criteres->>'model')) IS DISTINCT FROM lower(trim(child_r.criteres->>'model'))
  OR parent_r.criteres->>'vehicleType' IS DISTINCT FROM child_r.criteres->>'vehicleType'
 THEN RAISE EXCEPTION 'Les pièces supplémentaires doivent concerner le même véhicule et la même formule';END IF;
 minimum:=CASE WHEN child_r.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END;
 SELECT count(*) INTO ok_count FROM jsonb_array_elements(CASE WHEN jsonb_typeof(child_r.resultats->'pistes')='array'
 THEN child_r.resultats->'pistes' ELSE '[]'::jsonb END) AS x(p)
 WHERE x.p->>'pertinence_etoiles' ~ '^[1-5]$' AND (x.p->>'pertinence_etoiles')::integer>=minimum
 AND x.p->>'url' ~* '^https?://[^/]+' AND COALESCE(x.p->>'stock_declare','inconnue')<>'annonce_indisponible'
 AND mecascope_interne.auto_oem_admissible(child_r.criteres,child_r.resultats,x.p);
 IF ok_count=0 THEN RAISE EXCEPTION 'Aucun lien admissible pour cette pièce : supplément non facturé'; END IF;
 IF EXISTS(SELECT 1 FROM mecascope_interne.auto_commandes WHERE recherche_id=p_complement AND statut IN ('payee','en_attente'))
 THEN RAISE EXCEPTION 'Cette recherche possède déjà une commande';END IF;
 IF EXISTS(SELECT 1 FROM mecascope_interne.auto_complements WHERE recherche_complement=p_complement AND recherche_parent<>p_parent)
 THEN RAISE EXCEPTION 'Cette recherche complémentaire appartient à un autre panier';END IF;
 SELECT count(*) INTO n FROM mecascope_interne.auto_complements WHERE recherche_parent=p_parent;
 IF n>=8 AND NOT EXISTS(SELECT 1 FROM mecascope_interne.auto_complements WHERE recherche_parent=p_parent AND recherche_complement=p_complement)
 THEN RAISE EXCEPTION 'Maximum de huit pièces complémentaires par paiement';END IF;
 INSERT INTO mecascope_interne.auto_complements(recherche_parent,recherche_complement,utilisateur)
 VALUES(p_parent,p_complement,auth.uid())
 ON CONFLICT(recherche_complement) DO NOTHING;
 RETURN public.meca_auto_panier_etat(p_parent);
END $function$;

CREATE OR REPLACE FUNCTION public.meca_auto_panier_preparer(p_parent uuid, p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE cmd record; prepared jsonb; n integer; total integer; basket record;
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user
 THEN RAISE EXCEPTION 'Session cliente incorrecte' USING errcode='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text),19119);
 prepared:=public.meca_auto_preparer_commande(p_parent,p_user);
 IF (prepared->>'deja_paye')::boolean THEN RAISE EXCEPTION 'Prestation déjà payée';END IF;
 SELECT * INTO cmd FROM mecascope_interne.auto_commandes
 WHERE recherche_id=p_parent AND utilisateur=p_user AND statut='en_attente' FOR UPDATE;
 IF NOT FOUND OR cmd.stripe_session_id IS NOT NULL THEN RAISE EXCEPTION 'Paiement déjà engagé';END IF;
 SELECT count(*) INTO n FROM mecascope_interne.auto_complements WHERE recherche_parent=p_parent AND utilisateur=p_user AND statut='reservee';
 IF EXISTS (
  SELECT 1 FROM mecascope_interne.auto_complements c
  JOIN mecascope_interne.recherches_autonomes r ON r.id=c.recherche_complement AND r.utilisateur=c.utilisateur
  WHERE c.recherche_parent=p_parent AND c.utilisateur=p_user AND c.statut='reservee'
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.resultats->'pistes')='array'
        THEN r.resultats->'pistes' ELSE '[]'::jsonb END) AS e(p)
      WHERE (CASE WHEN e.p->>'pertinence_etoiles' ~ '^[1-5]$' THEN (e.p->>'pertinence_etoiles')::integer ELSE 0 END)
        >= CASE WHEN r.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END
      AND e.p->>'url' ~* '^https?://[^/]+'
      AND coalesce(e.p->>'stock_declare','inconnue')<>'annonce_indisponible'
      AND mecascope_interne.auto_oem_admissible(r.criteres,r.resultats,e.p)
    )
 ) THEN RAISE EXCEPTION 'Une pièce complémentaire doit être relancée ou retirée. Aucun paiement lancé.'; END IF;
 IF n NOT BETWEEN 1 AND 8 THEN RAISE EXCEPTION 'Aucune pièce complémentaire éligible dans le panier';END IF;
 total:=cmd.montant_centimes+300*n;
 INSERT INTO mecascope_interne.auto_paniers(recherche_parent,utilisateur,commande_principale,montant_base_centimes,montant_total_centimes,nombre_complements)
 VALUES(p_parent,p_user,cmd.id,cmd.montant_centimes,total,n)
 ON CONFLICT(recherche_parent) DO UPDATE SET
 montant_base_centimes=excluded.montant_base_centimes,montant_total_centimes=excluded.montant_total_centimes,
 nombre_complements=excluded.nombre_complements
 WHERE mecascope_interne.auto_paniers.stripe_session_id IS NULL AND mecascope_interne.auto_paniers.statut='en_attente';
 SELECT * INTO basket FROM mecascope_interne.auto_paniers WHERE recherche_parent=p_parent AND utilisateur=p_user;
 IF NOT FOUND OR basket.stripe_session_id IS NOT NULL OR basket.montant_total_centimes<>total THEN RAISE EXCEPTION 'Panier verrouillé';END IF;
 RETURN jsonb_build_object('panier_id',basket.id,'commande_id',cmd.id,'base_centimes',cmd.montant_centimes,
 'total_centimes',total,'complements',n,'utilisateur',p_user,'recherche_id',p_parent);
END $function$;

