-- La clôture est conservée. Lecture uniquement du dossier et de ses critères techniques.
create or replace function public.meca_admin_base_recherche(p_type text,p_dossier uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare d jsonb; ref_web uuid; web record; ref text; 
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege; end if;
 if p_type='particulier' then
  select coalesce(details,'{}'::jsonb),reference into d,ref
   from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null;
  if d->>'_meca_web_recherche' ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   ref_web:=(d->>'_meca_web_recherche')::uuid;
  end if;
 elsif p_type='professionnel' then
  select jsonb_build_object('brand',marque,'model',modele,'year',annee,'part',piece,'ref',reference_piece,
   'vehicleType','automobile') into d from public.meca_recherches where id=p_dossier;
 elsif p_type='passif' then
  select coalesce(criteres,'{}'::jsonb)||jsonb_build_object('zone',zone),recherche_id into d,ref_web
   from public.meca_clients_passifs where id=p_dossier;
 elsif p_type='web' then
  select criteres into d from mecascope_interne.recherches_autonomes where id=p_dossier;
  ref_web:=p_dossier;
 else raise exception 'Type de dossier inconnu';end if;
 if d is null then raise no_data_found;end if;
 select r.criteres,r.resultats,r.cree_le,r.id,exists(select 1 from mecascope_interne.auto_commandes c
   where c.recherche_id=r.id and c.utilisateur=r.utilisateur and c.statut='payee')
   and coalesce(r.resultats->>'moteur_revision','')<>'auto2-oem-exact-v1' as paiement_historique
  into web from mecascope_interne.recherches_autonomes r where r.id=ref_web;
 return jsonb_build_object('details',d,'reference',ref,'web_id',web.id,'criteres_web',web.criteres,
  'resultats_web',web.resultats,'date_web',web.cree_le,'paiement_historique',web.paiement_historique);
end $$;
revoke all on function public.meca_admin_base_recherche(text,uuid) from public,anon;
grant execute on function public.meca_admin_base_recherche(text,uuid) to authenticated;

-- Un seul classement documentaire pour le compteur public et le contrôle interne.
create or replace function mecascope_interne.auto_selection_documentaire(p_criteres jsonb,p_rapport jsonb,p_legacy_paid boolean)
returns table(piste jsonb,ordre bigint)
language sql stable set search_path to '' as $$
 select elem,ord
 from jsonb_array_elements(case when jsonb_typeof(p_rapport->'pistes')='array'
  then p_rapport->'pistes' else '[]'::jsonb end) with ordinality as x(elem,ord)
 where (case when elem->>'pertinence_etoiles' ~ '^[1-5]$' then (elem->>'pertinence_etoiles')::integer else 0 end)
  >=case when p_criteres->>'formule_voulue'='1990' then 3 else 4 end
 and elem->>'url' ~* '^https?://[^/]+'
 and coalesce(elem->>'stock_declare','inconnue')<>'annonce_indisponible'
 and (coalesce(p_legacy_paid,false) or mecascope_interne.auto_oem_admissible(p_criteres,p_rapport,elem))
 order by (elem->>'pertinence_etoiles')::integer desc,ord
 limit case when p_criteres->>'formule_voulue'='1990' then 10 else 3 end
$$;
revoke all on function mecascope_interne.auto_selection_documentaire(jsonb,jsonb,boolean) from public,anon,authenticated;

create or replace function public.meca_admin_selection_documentaire(p_criteres jsonb,p_rapport jsonb,p_legacy_paid boolean default false)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('url',piste->>'url','titre',piste->>'titre',
   'etoiles',piste->>'pertinence_etoiles','ordre',ordre)
   order by (piste->>'pertinence_etoiles')::int desc,ordre)
  from mecascope_interne.auto_selection_documentaire(p_criteres,p_rapport,p_legacy_paid)),'[]'::jsonb);
end $$;
revoke all on function public.meca_admin_selection_documentaire(jsonb,jsonb,boolean) from public,anon;
grant execute on function public.meca_admin_selection_documentaire(jsonb,jsonb,boolean) to authenticated;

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
   SELECT s.piste AS p FROM mecascope_interne.auto_selection_documentaire(rec.criteres,result,legacy_paid) s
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

notify pgrst, 'reload schema';
