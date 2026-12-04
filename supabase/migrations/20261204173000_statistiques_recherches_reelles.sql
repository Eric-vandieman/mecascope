-- Apply the audited search-ID exclusions consistently, without deleting searches or altering traffic.
CREATE OR REPLACE FUNCTION public.meca_admin_auto_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare data jsonb;
 jour_paris date := (now() at time zone 'Europe/Paris')::date;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.meca_admins a where a.user_id=auth.uid())
  or exists(select 1 from mecascope_interne.administrateurs a where a.utilisateur=auth.uid())
 ) then raise exception 'Accès administrateur requis' using errcode='42501';end if;
 with recherches_reelles as (
  select r.* from mecascope_interne.recherches_autonomes r where not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id)
 ), par_jour as (
  select (r.cree_le at time zone 'Europe/Paris')::date jour,
   count(*) n, count(*) filter(where statut='terminee') terminees,
   count(*) filter(where criteres->>'formule_voulue'='990') france,
   count(*) filter(where criteres->>'formule_voulue'='1990') monde,
   count(*) filter(where jsonb_array_length(case when jsonb_typeof(resultats->'pistes')='array'
    then resultats->'pistes' else '[]'::jsonb end)>0) pistes
  from recherches_reelles r
  where r.cree_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')
  group by 1
 )
 select jsonb_build_object(
   'jour_paris',jour_paris,
   'recherches_par_jour',(select jsonb_agg(jsonb_build_object(
     'jour',jour_paris-g.i,'total',coalesce(j.n,0),'terminees',coalesce(j.terminees,0),
     'france',coalesce(j.france,0),'monde',coalesce(j.monde,0),'pistes',coalesce(j.pistes,0)
    ) order by g.i)
    from generate_series(0,29) as g(i) left join par_jour j on j.jour=jour_paris-g.i),
   'recherches_aujourdhui',count(*) filter(where r.cree_le>=(jour_paris::timestamp at time zone 'Europe/Paris')),
   'recherches_7j',count(*) filter(where r.cree_le>=((jour_paris-6)::timestamp at time zone 'Europe/Paris')),
   'recherches_30j',count(*) filter(where r.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'terminees_30j',count(*) filter(where r.statut='terminee' and r.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'avec_pistes_30j',count(*) filter(where r.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') and jsonb_typeof(r.resultats->'pistes')='array' and jsonb_array_length(r.resultats->'pistes')>0),
   'avec_variantes_30j',count(*) filter(where r.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') and r.resultats->>'variantes_a_confirmer'='true'),
   'offres_verifiees_30j',count(*) filter(where o.recherche_id is not null and r.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'prestations_payees_30j',count(*) filter(where c.statut='payee' and c.payee_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'ca_prestations_centimes_30j',coalesce(sum(c.montant_centimes) filter(where c.statut='payee' and c.payee_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris')),0),
   'recherches_total',(SELECT count(*) from recherches_reelles),
   'recherches_humaines_total',(SELECT count(*) FROM mecascope_interne.auto_recherches_humaines h WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=h.recherche_id)),
   'clients_visiteurs_2_0',(SELECT count(DISTINCT r2.utilisateur) from recherches_reelles r2),
   'recherches_aujourdhui_paris',(SELECT count(*) from recherches_reelles r2
      WHERE (r2.cree_le AT TIME ZONE 'Europe/Paris')::date = (now() AT TIME ZONE 'Europe/Paris')::date),
   'avec_liens_30j',(SELECT count(*) from recherches_reelles r2
      WHERE r2.cree_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')
      AND EXISTS(SELECT 1 FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(r2.resultats->'pistes')='array' THEN r2.resultats->'pistes' ELSE '[]'::jsonb END
       ) p WHERE p->>'pertinence_etoiles' ~ '^[1-5]$'
        AND (p->>'pertinence_etoiles')::integer >= CASE WHEN r2.criteres->>'formule_voulue'='1990' THEN 3 ELSE 4 END
        AND p->>'url' ~* '^https?://[^/]+'
        AND coalesce(p->>'stock_declare','inconnue')<>'annonce_indisponible')),
   'paniers_30j',(SELECT count(*) FROM mecascope_interne.auto_paniers p
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=p.recherche_parent) AND p.cree_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'pieces_complementaires_30j',(SELECT coalesce(sum(p.nombre_complements),0) FROM mecascope_interne.auto_paniers p
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=p.recherche_parent) AND p.cree_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'paniers_payes_30j',(SELECT count(*) FROM mecascope_interne.auto_paniers p
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=p.recherche_parent) AND p.statut='payee' AND p.payee_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'ca_paniers_centimes_30j',(SELECT coalesce(sum(p.montant_total_centimes),0) FROM mecascope_interne.auto_paniers p
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=p.recherche_parent) AND p.statut='payee' AND p.payee_le >= ((jour_paris-29)::timestamp at time zone 'Europe/Paris')),
   'recherches_france_30j',(SELECT count(*) from recherches_reelles r2
      WHERE r2.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') AND r2.criteres->>'formule_voulue'='990'),
   'recherches_monde_30j',(SELECT count(*) from recherches_reelles r2
      WHERE r2.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') AND r2.criteres->>'formule_voulue'='1990'),
   'avec_liens_france_30j',(SELECT count(*) from recherches_reelles r2
      WHERE r2.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') AND r2.criteres->>'formule_voulue'='990'
      AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r2.resultats->'pistes')='array'
        THEN r2.resultats->'pistes' ELSE '[]'::jsonb END) p
       WHERE p->>'pertinence_etoiles' ~ '^[1-5]$' AND (p->>'pertinence_etoiles')::integer>=4
         AND p->>'url' ~* '^https?://[^/]+' AND coalesce(p->>'stock_declare','inconnue')<>'annonce_indisponible')),
   'avec_liens_monde_30j',(SELECT count(*) from recherches_reelles r2
      WHERE r2.cree_le>=((jour_paris-29)::timestamp at time zone 'Europe/Paris') AND r2.criteres->>'formule_voulue'='1990'
      AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r2.resultats->'pistes')='array'
        THEN r2.resultats->'pistes' ELSE '[]'::jsonb END) p
       WHERE p->>'pertinence_etoiles' ~ '^[1-5]$' AND (p->>'pertinence_etoiles')::integer>=3
         AND p->>'url' ~* '^https?://[^/]+' AND coalesce(p->>'stock_declare','inconnue')<>'annonce_indisponible')),
   'humaines_en_attente',(SELECT count(*) FROM mecascope_interne.auto_recherches_humaines h
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=h.recherche_id) AND h.statut IN ('a_traiter','en_cours','resultat_a_verifier')),
   'humaines_piece_trouvee',(SELECT count(*) FROM mecascope_interne.auto_recherches_humaines h
      WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=h.recherche_id) AND h.statut='piece_trouvee'),
   'cout_api',null
 ) into data
 from recherches_reelles r
 left join mecascope_interne.auto_offres_verifiees o on o.recherche_id=r.id
 left join mecascope_interne.auto_commandes c on c.recherche_id=r.id;
 return data;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_api_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare data jsonb;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.meca_admins a where a.user_id=auth.uid())
  or exists(select 1 from mecascope_interne.administrateurs a where a.utilisateur=auth.uid())
 ) then raise exception 'Accès administrateur requis' using errcode='42501';end if;
 select jsonb_build_object(
   'tavily_recherches_30j',coalesce(sum(case when r.resultats->'appels_api'->>'tavily_recherche' ~ '^[0-9]+$' then (r.resultats->'appels_api'->>'tavily_recherche')::integer else 0 end),0),
   'tavily_extractions_30j',coalesce(sum(case when r.resultats->'appels_api'->>'tavily_extraction' ~ '^[0-9]+$' then (r.resultats->'appels_api'->>'tavily_extraction')::integer else 0 end),0),
   'tavily_oem_30j',coalesce(sum(case when r.resultats->'appels_api'->>'tavily_oem' ~ '^[0-9]+$' then (r.resultats->'appels_api'->>'tavily_oem')::integer else 0 end),0),
   'cout_api_eur',null,
   'prix_api_non_connus',true
 ) into data
 from mecascope_interne.recherches_autonomes r
 where r.cree_le>=(((now() at time zone 'Europe/Paris')::date-29)::timestamp at time zone 'Europe/Paris')
   and not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id);
 return data;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_recherches(p_limite integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare data jsonb;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.meca_admins a where a.user_id=auth.uid())
  or exists(select 1 from mecascope_interne.administrateurs a where a.utilisateur=auth.uid())
 ) then raise exception 'Accès administrateur requis' using errcode='42501';end if;
 select coalesce(jsonb_agg(x.obj order by x.cree_le desc,x.id desc),'[]'::jsonb) into data
 from (
  select r.cree_le,r.id,jsonb_build_object(
   'id',r.id,'statut',r.statut,'date_recherche',r.cree_le,
   'criteres',r.criteres,'pistes',coalesce(r.resultats->'pistes','[]'::jsonb),
   'preuves_automatiques',coalesce(r.resultats->'preuves_automatiques','{}'::jsonb),
   'nombre_cibles',coalesce((r.resultats->>'nombre_cibles')::integer,0),
   'variantes_a_confirmer',coalesce((r.resultats->>'variantes_a_confirmer')::boolean,true),
   'message',coalesce(r.resultats->>'message',''),
   'offre_verifiee',o.recherche_id is not null,
   'verification',o.verification,'prix_piece_centimes',o.prix_piece_centimes,
   'prix_prestation_centimes',case when r.criteres->>'formule_voulue'='1990' then 990 else 490 end,
   'commande_statut',c.statut
  ) obj
  from mecascope_interne.recherches_autonomes r
  left join mecascope_interne.auto_offres_verifiees o on o.recherche_id=r.id
  left join mecascope_interne.auto_commandes c on c.recherche_id=r.id
  where not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id)
  order by r.cree_le desc,r.id desc limit greatest(1,least(coalesce(p_limite,30),100))
 ) x;
 return data;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_recherches_jour(p_jour date, p_page integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare data jsonb;
begin
 if auth.uid() is null or not (
  exists(select 1 from public.meca_admins a where a.user_id=auth.uid())
  or exists(select 1 from mecascope_interne.administrateurs a where a.utilisateur=auth.uid())
 ) then raise exception 'Accès administrateur requis' using errcode='42501';end if;
 if p_jour is null or p_jour not between date '2026-11-25' and (now() at time zone 'Europe/Paris')::date or p_page is null or p_page not between 1 and 10000
 then raise exception 'Période ou page non autorisée' using errcode='22023';end if;
 select coalesce(jsonb_agg(x.obj order by x.cree_le desc,x.id desc),'[]'::jsonb) into data
 from (
  select r.cree_le,r.id,jsonb_build_object(
   'id',r.id,'statut',r.statut,'date_recherche',r.cree_le,
   'criteres',r.criteres,'pistes',coalesce(r.resultats->'pistes','[]'::jsonb),
   'preuves_automatiques',coalesce(r.resultats->'preuves_automatiques','{}'::jsonb),
   'nombre_cibles',coalesce((r.resultats->>'nombre_cibles')::integer,0),
   'variantes_a_confirmer',coalesce((r.resultats->>'variantes_a_confirmer')::boolean,true),
   'message',coalesce(r.resultats->>'message',''),
   'offre_verifiee',o.recherche_id is not null,
   'verification',o.verification,'prix_piece_centimes',o.prix_piece_centimes,
   'prix_prestation_centimes',case when r.criteres->>'formule_voulue'='1990' then 990 else 490 end,
   'commande_statut',c.statut
  ) obj
  from mecascope_interne.recherches_autonomes r
  left join mecascope_interne.auto_offres_verifiees o on o.recherche_id=r.id
  left join mecascope_interne.auto_commandes c on c.recherche_id=r.id
  where not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id)
   and r.cree_le>=p_jour::timestamp at time zone 'Europe/Paris'
   and r.cree_le<(p_jour+1)::timestamp at time zone 'Europe/Paris'
  order by r.cree_le desc,r.id desc limit 25 offset (p_page-1)*25
 ) x;
 return data;
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_stats_pieces()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    EXISTS(SELECT 1 FROM mecascope_interne.administrateurs WHERE utilisateur=auth.uid())
    OR EXISTS(SELECT 1 FROM public.meca_admins WHERE user_id=auth.uid())
  ) THEN RAISE EXCEPTION 'Administration réservée' USING errcode='42501'; END IF;
  WITH base AS (
    SELECT r.id,r.cree_le,r.statut,
      trim(coalesce(r.criteres->>'part','')) AS piece,
      trim(coalesce(r.criteres->>'brand','')) AS marque,
      trim(coalesce(r.criteres->>'model','')) AS modele,
      COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(r.resultats->'pistes')='array'
        THEN r.resultats->'pistes' ELSE '[]'::jsonb END),0) AS pistes
    FROM mecascope_interne.recherches_autonomes r
    LEFT JOIN public.meca_auto_visiteurs v ON v.utilisateur=r.utilisateur
    WHERE not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id)
    AND (v.nom IS NULL OR (
      v.nom !~* 'test[[:space:]]+technique'
      AND lower(regexp_replace(v.nom,'[^a-z]','','g')) NOT IN ('ericvandieman','ericvandiman')
    ))
    AND (v.email IS NULL OR lower(v.email) NOT IN ('vandieman-eric@hotmail.fr'))
  ), cleaned AS (
    SELECT *,lower(regexp_replace(piece,'[[:space:]]+',' ','g')) AS piece_cle FROM base
    WHERE piece<>'' AND piece !~* '^(test|essai|aucune|inconnu|n/?a)$'
  ), grouped AS (
    SELECT piece_cle,min(piece) piece,count(*) demandes,
      count(*) FILTER(WHERE cree_le>=now()-interval '30 days') demandes_30j,
      count(*) FILTER(WHERE statut='terminee') terminees,
      count(*) FILTER(WHERE pistes>0) avec_pistes,
      count(*) FILTER(WHERE statut='terminee' AND pistes=0) sans_pistes,
      count(*) FILTER(WHERE statut NOT IN ('terminee','erreur','echouee')) en_cours,
      max(cree_le) derniere_recherche,
      (array_agg(DISTINCT marque) FILTER(WHERE marque<>''))[1:8] marques
    FROM cleaned GROUP BY piece_cle
  )
  SELECT jsonb_build_object(
    'recherches', (SELECT count(*) FROM cleaned),
    'types_pieces', (SELECT count(*) FROM grouped),
    'avec_pistes', (SELECT count(*) FROM cleaned WHERE pistes>0),
    'sans_pistes', (SELECT count(*) FROM cleaned WHERE statut='terminee' AND pistes=0),
    'en_cours', (SELECT count(*) FROM cleaned WHERE statut NOT IN ('terminee','erreur','echouee')),
    'recherches_30j', (SELECT count(*) FROM cleaned WHERE cree_le>=now()-interval '30 days'),
    'pieces',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY demandes DESC,derniere_recherche DESC)
      FROM (SELECT * FROM grouped ORDER BY demandes DESC,derniere_recherche DESC LIMIT 300) g),'[]'::jsonb),
    'recherches_recentes',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'piece',piece,'marque',marque,'modele',modele,'date',cree_le,'statut',statut,'avec_pistes',pistes>0
    ) ORDER BY cree_le DESC) FROM (SELECT * FROM cleaned ORDER BY cree_le DESC LIMIT 100) q),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_stats_journalieres(p_jours integer DEFAULT 365)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare allowed boolean; start_day date := date '2026-11-25'; today_paris date := (now() at time zone 'Europe/Paris')::date;
begin
 select exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
 or exists(select 1 from public.meca_admins where user_id=auth.uid()) into allowed;
 if not allowed then raise insufficient_privilege using message='Administration réservée'; end if;
 if p_jours not in (7,15,30,60,90,180,365) then raise exception 'Période non autorisée'; end if;
 return jsonb_build_object(
 'depuis',start_day,'aujourdhui',today_paris,'periode_jours',p_jours,
 'journal',coalesce((
 with jours as (
 select d::date as jour from generate_series(today_paris-(p_jours-1),today_paris,interval '1 day') as t(d)
 ), visite as (
 select v.jour,count(*)::int as vues,count(distinct v.visiteur_hash)::int as uniques
 from public.meca_visites_site v where v.jour >= greatest(today_paris-(p_jours-1),start_day) and v.jour<=today_paris group by v.jour
 ), auto_search as (
 select (cree_le at time zone 'Europe/Paris')::date jour,count(*)::int auto_recherches,
 count(*) filter (where statut='terminee')::int auto_terminees
 from mecascope_interne.recherches_autonomes rs
 where rs.cree_le >= (greatest(today_paris-(p_jours-1),start_day)::timestamp at time zone 'Europe/Paris')
 and not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=rs.id)
 group by 1
 ), auto_humain as (
 select (cree_le at time zone 'Europe/Paris')::date jour,count(*)::int auto_humaines
 from mecascope_interne.auto_recherches_humaines
 where cree_le >= (greatest(today_paris-(p_jours-1),start_day)::timestamp at time zone 'Europe/Paris') and not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=auto_recherches_humaines.recherche_id) group by 1
 ), auto_paie as (
 select jour,type,count(*)::int n,coalesce(sum(centimes),0)::bigint montant
 from (
 select (payee_le at time zone 'Europe/Paris')::date jour,'web' type,montant_centimes centimes from mecascope_interne.auto_commandes where payee_le is not null and not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=auto_commandes.recherche_id)
 union all select (payee_le at time zone 'Europe/Paris')::date,'humaine',montant_centimes from mecascope_interne.auto_human_commandes where payee_le is not null
 union all select (payee_le at time zone 'Europe/Paris')::date,'express',montant_centimes from mecascope_interne.auto_human_express_commandes where payee_le is not null
 union all select (payee_le at time zone 'Europe/Paris')::date,'complement',prix_centimes from mecascope_interne.auto_complements where payee_le is not null
 ) paiement where jour>=greatest(today_paris-(p_jours-1),start_day) and jour<=today_paris group by jour,type
 ), auto_jour as (
 select jour,jsonb_object_agg(type,jsonb_build_object('nombre',n,'centimes',montant)) as data from auto_paie group by jour
 ), demandes as (
 select (d.cree_le at time zone 'Europe/Paris')::date as jour,count(*)::int as demandes,
 count(*) filter (where d.urgent is true)::int as urgentes
 from public.meca_demandes_unitaires d where d.cree_le >= (greatest(today_paris-(p_jours-1),start_day)::timestamp at time zone 'Europe/Paris') group by 1
 ), pro as (
 select (r.cree_le at time zone 'Europe/Paris')::date jour,count(*)::int as demandes_pro
 from public.meca_recherches r where r.cree_le >= (greatest(today_paris-(p_jours-1),start_day)::timestamp at time zone 'Europe/Paris') group by 1
 ), evenements as (
 select jour,type,count(*)::int as total from (
 select (devis_envoye_le at time zone 'Europe/Paris')::date jour,'devis_envoyes' type from public.meca_demandes_unitaires where devis_envoye_le is not null
 union all select (devis_accepte_le at time zone 'Europe/Paris')::date,'devis_acceptes' from public.meca_demandes_unitaires where devis_accepte_le is not null
 union all select (devis_refuse_le at time zone 'Europe/Paris')::date,'devis_refuses' from public.meca_demandes_unitaires where devis_refuse_le is not null
 union all select (recherche_debut_le at time zone 'Europe/Paris')::date,'recherches' from public.meca_demandes_unitaires where recherche_debut_le is not null and (empreinte_autorisee_le is not null or initial_paid_at is not null)
 union all select (resultat_verifie_le at time zone 'Europe/Paris')::date,'resultats_verifies' from public.meca_demandes_unitaires where resultat_verifie_le is not null
 union all select (resultat_accepte_client_le at time zone 'Europe/Paris')::date,'resultats_acceptes' from public.meca_demandes_unitaires where resultat_accepte_client_le is not null
 union all select (revision_demandee_le at time zone 'Europe/Paris')::date,'revisions' from public.meca_demandes_unitaires where revision_demandee_le is not null
 union all select (devis_page_consultee_le at time zone 'Europe/Paris')::date,'devis_consultes' from public.meca_demandes_unitaires where devis_page_consultee_le is not null
 union all select (initial_paid_at at time zone 'Europe/Paris')::date,'paiements_initiaux' from public.meca_demandes_unitaires where initial_paid_at is not null
 union all select (solde_paid_at at time zone 'Europe/Paris')::date,'paiements_soldes' from public.meca_demandes_unitaires where solde_paid_at is not null
 union all select (empreinte_autorisee_le at time zone 'Europe/Paris')::date,'empreintes_autorisees' from public.meca_demandes_unitaires where empreinte_autorisee_le is not null
 union all select (empreinte_capturee_le at time zone 'Europe/Paris')::date,'empreintes_capturees' from public.meca_demandes_unitaires where empreinte_capturee_le is not null
 ) x where jour>=greatest(today_paris-(p_jours-1),start_day) and jour<=today_paris
 group by jour,type
 ), evenement_jour as (
 select jour,jsonb_object_agg(type,total) compte from evenements group by jour
 )
 select jsonb_agg(
 jsonb_build_object('jour',to_char(j.jour,'YYYY-MM-DD'),'mesure',j.jour>=start_day,
 'visiteurs',case when j.jour>=start_day then coalesce(v.uniques,0) else null end,
 'pages',case when j.jour>=start_day then coalesce(v.vues,0) else null end,
 'demandes',case when j.jour>=start_day then coalesce(d.demandes,0) else null end,
 'urgentes',case when j.jour>=start_day then coalesce(d.urgentes,0) else null end,
 'demandes_pro',case when j.jour>=start_day then coalesce(p.demandes_pro,0) else null end,

 'auto_recherches',case when j.jour>=start_day then coalesce(a.auto_recherches,0) else null end,
 'auto_terminees',case when j.jour>=start_day then coalesce(a.auto_terminees,0) else null end,
 'auto_humaines',case when j.jour>=start_day then coalesce(h.auto_humaines,0) else null end,
 'auto_web_paiements',case when j.jour>=start_day then coalesce((ap.data->'web'->>'nombre')::int,0) else null end,
 'auto_humaines_paiements',case when j.jour>=start_day then coalesce((ap.data->'humaine'->>'nombre')::int,0) else null end,
 'auto_express_paiements',case when j.jour>=start_day then coalesce((ap.data->'express'->>'nombre')::int,0) else null end,
 'auto_complements_paiements',case when j.jour>=start_day then coalesce((ap.data->'complement'->>'nombre')::int,0) else null end,
 'auto_web_eur',case when j.jour>=start_day then coalesce((ap.data->'web'->>'centimes')::numeric,0)/100 else null end,
 'auto_humaines_eur',case when j.jour>=start_day then coalesce((ap.data->'humaine'->>'centimes')::numeric,0)/100 else null end,
 'auto_express_eur',case when j.jour>=start_day then coalesce((ap.data->'express'->>'centimes')::numeric,0)/100 else null end,
 'auto_complements_eur',case when j.jour>=start_day then coalesce((ap.data->'complement'->>'centimes')::numeric,0)/100 else null end,
 'auto_total_eur',case when j.jour>=start_day then (coalesce((ap.data->'web'->>'centimes')::numeric,0)+coalesce((ap.data->'humaine'->>'centimes')::numeric,0)+coalesce((ap.data->'express'->>'centimes')::numeric,0)+coalesce((ap.data->'complement'->>'centimes')::numeric,0))/100 else null end,
 'devis_envoyes',case when j.jour>=start_day then coalesce((e.compte->>'devis_envoyes')::int,0) else null end,
 'devis_acceptes',case when j.jour>=start_day then coalesce((e.compte->>'devis_acceptes')::int,0) else null end,
 'devis_refuses',case when j.jour>=start_day then coalesce((e.compte->>'devis_refuses')::int,0) else null end,
 'recherches',case when j.jour>=start_day then coalesce((e.compte->>'recherches')::int,0) else null end,
 'resultats_verifies',case when j.jour>=start_day then coalesce((e.compte->>'resultats_verifies')::int,0) else null end,
 'resultats_acceptes',case when j.jour>=start_day then coalesce((e.compte->>'resultats_acceptes')::int,0) else null end,
 'revisions',case when j.jour>=start_day then coalesce((e.compte->>'revisions')::int,0) else null end,
 'devis_consultes',case when j.jour>=start_day then coalesce((e.compte->>'devis_consultes')::int,0) else null end,
 'paiements_initiaux',case when j.jour>=start_day then coalesce((e.compte->>'paiements_initiaux')::int,0) else null end,
 'paiements_soldes',case when j.jour>=start_day then coalesce((e.compte->>'paiements_soldes')::int,0) else null end,
 'empreintes_autorisees',case when j.jour>=start_day then coalesce((e.compte->>'empreintes_autorisees')::int,0) else null end,
 'empreintes_capturees',case when j.jour>=start_day then coalesce((e.compte->>'empreintes_capturees')::int,0) else null end
 ) order by j.jour)
 from jours j left join visite v on j.jour=v.jour left join demandes d on j.jour=d.jour
 left join pro p on j.jour=p.jour left join auto_search a on j.jour=a.jour left join auto_humain h on j.jour=h.jour left join auto_jour ap on j.jour=ap.jour left join evenement_jour e on j.jour=e.jour
 ),'[]'::jsonb)
 );
end $function$;

REVOKE ALL ON FUNCTION public.meca_admin_auto_recherches_jour(date,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meca_admin_auto_recherches_jour(date,integer) TO authenticated;
