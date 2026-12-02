-- Read only the technical search criteria or the paid contact belonging to the caller.
CREATE OR REPLACE FUNCTION public.meca_auto_reprendre_dossier(p_id uuid,p_usage text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $body$
DECLARE uid uuid:=auth.uid(); c jsonb; f jsonb; v jsonb; out jsonb;
BEGIN
 IF uid IS NULL OR coalesce(p_usage,'') NOT IN ('criteres','contact')
 THEN RAISE EXCEPTION 'Session requise' USING errcode='42501'; END IF;
 SELECT r.criteres INTO c FROM mecascope_interne.recherches_autonomes r
 WHERE r.id=p_id AND r.utilisateur=uid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Recherche inaccessible' USING errcode='42501'; END IF;
 IF p_usage='contact' THEN
  SELECT jsonb_build_object('nom',concat_ws(' ',co.prenom,co.nom),'email',co.email,'telephone',co.telephone) INTO out
  FROM mecascope_interne.auto_commandes cmd
  JOIN mecascope_interne.auto_coordonnees_paiement co ON co.commande_id=cmd.id
   AND co.stripe_session_id=cmd.stripe_session_id
  WHERE cmd.recherche_id=p_id AND cmd.utilisateur=uid AND cmd.statut='payee';
  RETURN out;
 END IF;
 f:=coalesce(c->'saisie_formulaire','{}'::jsonb);
 v:=f||jsonb_strip_nulls(jsonb_build_object(
   'vehicleType',c->'vehicleType','brand',c->'brand','model',c->'model','year',c->'year','vin',c->'vin',
   'part',c->'part','engine',c->'engine','gearbox',c->'gearbox','fuel',c->'fuel','ref',c->'ref',
   'gearbox_ref',c->'gearbox_ref','acceptCompatible',c->'acceptCompatible',
   'notes',coalesce(nullif(f->>'notes',''),c->>'description_precise',''),'searchZone',c->>'zone'));
 SELECT coalesce(jsonb_object_agg(k,value),'{}'::jsonb) INTO out FROM jsonb_each(v) AS j(k,value)
 WHERE k IN ('vehicleType','brand','model','year','engine','trim','vin','registration','fuel',
 'gearbox','gearbox_ref','ref','part','colourType','colourCode','notes','acceptCompatible','searchZone');
 RETURN out;
END $body$;
REVOKE ALL ON FUNCTION public.meca_auto_reprendre_dossier(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.meca_auto_reprendre_dossier(uuid,text) TO authenticated;

-- Append only documentary port and origin fields. Existing eligibility, paid unlock,
-- ordering and masking rules remain identical.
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
   'port_annonce_eur',x->'preuves'->'port'->'amount',
    'expedition_france_annoncee',coalesce(x->'preuves'->'port'->'dispatchFrance'='true'::jsonb,false),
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
    'port_annonce_eur',x.p->'preuves'->'port'->'amount',
    'expedition_france_annoncee',coalesce(x.p->'preuves'->'port'->'dispatchFrance'='true'::jsonb,false),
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
