-- Linked to the actual Stripe session/command; never exposed through the preview API.
CREATE TABLE IF NOT EXISTS mecascope_interne.auto_coordonnees_paiement (
 commande_id uuid PRIMARY KEY REFERENCES mecascope_interne.auto_commandes(id) ON DELETE CASCADE,
 stripe_session_id text NOT NULL,
 nom text NOT NULL,
 prenom text NOT NULL,
 email text,
 telephone text,
 cree_le timestamptz NOT NULL DEFAULT now(),
 CHECK (email IS NOT NULL OR telephone IS NOT NULL)
);
ALTER TABLE mecascope_interne.auto_coordonnees_paiement ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mecascope_interne.auto_coordonnees_paiement FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.meca_auto_attacher_contact_session(
 p_recherche uuid, p_commande uuid, p_panier uuid, p_session text, p_contact jsonb)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $body$
DECLARE uid uuid:=auth.uid(); ok boolean; nom text; prenom text; email text; tel text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Session cliente incorrecte' USING errcode='42501'; END IF;
 nom:=btrim(coalesce(p_contact->>'nom','')); prenom:=btrim(coalesce(p_contact->>'prenom',''));
 email:=nullif(lower(btrim(coalesce(p_contact->>'email',''))),'');
 tel:=nullif(btrim(coalesce(p_contact->>'telephone','')),'');
 IF length(nom) NOT BETWEEN 1 AND 100 OR length(prenom) NOT BETWEEN 1 AND 100
   OR nom !~ '[[:alpha:]]' OR prenom !~ '[[:alpha:]]'
   OR nom ~ '[[:cntrl:]]' OR prenom ~ '[[:cntrl:]]'
   OR (email IS NULL AND tel IS NULL)
   OR (email IS NOT NULL AND (length(email)>254 OR email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR email ~ '@sessions[.]mecascope[.]fr$'))
   OR (tel IS NOT NULL AND (tel !~ '^[+]?[0-9 ().-]{9,22}$'
    OR length(regexp_replace(tel,'[^0-9]','','g')) NOT BETWEEN 9 AND 15))
 THEN RAISE EXCEPTION 'Nom, prénom et e-mail ou téléphone valides requis' USING errcode='22023'; END IF;
 IF NOT EXISTS (SELECT 1 FROM mecascope_interne.auto_commandes
   WHERE id=p_commande AND recherche_id=p_recherche AND utilisateur=uid AND statut='en_attente')
 THEN RETURN false; END IF;
 IF p_panier IS NOT NULL THEN
  IF NOT EXISTS (SELECT 1 FROM mecascope_interne.auto_paniers
    WHERE id=p_panier AND commande_principale=p_commande AND recherche_parent=p_recherche AND utilisateur=uid)
  THEN RETURN false; END IF;
  ok:=public.meca_auto_panier_attacher(p_panier,uid,p_session);
 ELSE
  ok:=public.meca_auto_attacher_session(p_commande,uid,p_session);
 END IF;
 IF ok IS DISTINCT FROM true THEN RETURN false; END IF;
 INSERT INTO mecascope_interne.auto_coordonnees_paiement(commande_id,stripe_session_id,nom,prenom,email,telephone)
 VALUES(p_commande,p_session,nom,prenom,email,tel)
 ON CONFLICT(commande_id) DO NOTHING;
 RETURN EXISTS (SELECT 1 FROM mecascope_interne.auto_coordonnees_paiement co
  WHERE co.commande_id=p_commande AND co.stripe_session_id=p_session);
END $body$;
REVOKE ALL ON FUNCTION public.meca_auto_attacher_contact_session(uuid,uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.meca_auto_attacher_contact_session(uuid,uuid,uuid,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION mecascope_interne.auto_contact_paiement(p_recherche uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $body$
 SELECT jsonb_build_object('nom',co.nom,'prenom',co.prenom,'email',co.email,
 'telephone',co.telephone,'enregistre_le',co.cree_le)
 FROM mecascope_interne.auto_commandes c
 JOIN mecascope_interne.auto_coordonnees_paiement co ON co.commande_id=c.id AND co.stripe_session_id=c.stripe_session_id
 WHERE c.recherche_id=p_recherche OR EXISTS (
  SELECT 1 FROM mecascope_interne.auto_complements x
  JOIN mecascope_interne.auto_paniers p ON p.recherche_parent=x.recherche_parent AND p.utilisateur=x.utilisateur
    AND p.stripe_session_id=c.stripe_session_id
  WHERE x.recherche_complement=p_recherche AND x.recherche_parent=c.recherche_id AND x.utilisateur=c.utilisateur
 )
 ORDER BY (c.recherche_id=p_recherche) DESC,c.cree_le DESC LIMIT 1;
$body$;
REVOKE ALL ON FUNCTION mecascope_interne.auto_contact_paiement(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.meca_auto_recherche_reserver(p_criteres jsonb, p_empreinte text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i uuid; s text; r jsonb; v_nom text; v_email text; v_tel text; v_cle text;
begin
 if auth.uid() is null then raise exception 'Connexion requise' using errcode='42501';end if;
 if length(coalesce(p_empreinte,''))<>64 or length(p_criteres::text)>6500 or jsonb_typeof(p_criteres)<>'object'
 then raise exception 'Paramètres de recherche incorrects';end if;
 perform pg_advisory_xact_lock(hashtext(auth.uid()::text),10491);
 -- L'aperçu gratuit ne demande aucune coordonnée. Garder la clé historique
 -- pour les anciennes sessions identifiées, sans en créer pour le web gratuit.
 select btrim(v.nom),lower(btrim(v.email)),coalesce(btrim(v.telephone),'')
 into v_nom,v_email,v_tel from public.meca_auto_visiteurs v where v.utilisateur=auth.uid();
 v_cle:=CASE WHEN v_nom IS NOT NULL AND v_email IS NOT NULL
 THEN encode(sha256(convert_to(jsonb_build_array(p_empreinte,v_nom,v_email,v_tel)::text,'UTF8')),'hex')
 ELSE p_empreinte END;
 select id,statut,resultats into i,s,r from mecascope_interne.recherches_autonomes
 where utilisateur=auth.uid() and empreinte=v_cle and cree_le>now()-interval '24 hours'
 order by cree_le desc limit 1;
 if found and s='terminee' then return jsonb_build_object('id',i,'statut',s,'cache',true);end if;
 if found and s='en_cours' then
   -- La tentative précédente peut avoir échoué pendant l'enregistrement.
   -- Réutiliser le dossier, sans consommer une nouvelle recherche de quota.
   return jsonb_build_object('id',i,'statut','en_cours',
     'cache',exists(select 1 from mecascope_interne.recherches_autonomes
       where id=i and cree_le>now()-interval '25 seconds'));
 end if;
 -- Pas de plafond de recherches quotidiennes : les essais et dossiers distincts
 -- restent autorisés. Le verrou et la réutilisation des requêtes identiques
 -- protègent contre les soumissions simultanées accidentelles.
 insert into mecascope_interne.recherches_autonomes(utilisateur,empreinte,criteres)
 values(auth.uid(),v_cle,p_criteres) returning id into i;
 return jsonb_build_object('id',i,'statut','en_cours','cache',false);
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_clients_v2(p_limite integer DEFAULT 200)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE data jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (
 EXISTS(SELECT 1 FROM public.meca_admins a WHERE a.user_id=auth.uid())
 OR EXISTS(SELECT 1 FROM mecascope_interne.administrateurs a WHERE a.utilisateur=auth.uid())
 ) THEN RAISE EXCEPTION 'Accès administrateur requis' USING errcode='42501'; END IF;
 SELECT COALESCE(jsonb_agg(q.data ORDER BY q.cree_le DESC),'[]'::jsonb) INTO data FROM (
 SELECT r.cree_le,
 jsonb_build_object(
 'id',r.id,'utilisateur',r.utilisateur,'cree_le',r.cree_le,'modifie_le',r.modifie_le,
 'nom',CASE WHEN pc.data IS NOT NULL THEN concat_ws(' ',pc.data->>'prenom',pc.data->>'nom') ELSE COALESCE(e.coordonnees->>'nom',v.nom,'') END,
 'email',CASE WHEN pc.data IS NOT NULL THEN coalesce(pc.data->>'email','') ELSE COALESCE(e.coordonnees->>'email',v.email,'') END,
 'telephone',CASE WHEN pc.data IS NOT NULL THEN coalesce(pc.data->>'telephone','') ELSE COALESCE(e.coordonnees->>'telephone',v.telephone,'') END,
 'statut',r.statut,'criteres',r.criteres,
 'resultat_message',COALESCE(r.resultats->>'message',''),
 'nombre_pistes',jsonb_array_length(CASE WHEN jsonb_typeof(r.resultats->'pistes')='array' THEN r.resultats->'pistes' ELSE '[]'::jsonb END),
 'formule_web',CASE WHEN r.criteres->>'formule_voulue'='1990' THEN 'monde_990' ELSE 'france_490' END,
 'formule_humaine',h.formule,'statut_humain',h.statut,
 'montant_web_centimes',c.montant_centimes,'statut_paiement',c.statut,
 'montant_panier_centimes',pan.montant_total_centimes,'statut_panier',pan.statut,
 'nombre_complements',COALESCE(pan.nombre_complements,0),
 'historique_disponible',EXISTS(SELECT 1 FROM mecascope_interne.auto_preuves_dossiers a WHERE a.recherche_id=r.id)
 ) AS data
 FROM mecascope_interne.recherches_autonomes r
 LEFT JOIN public.meca_auto_visiteurs v ON v.utilisateur=r.utilisateur
 LEFT JOIN LATERAL (SELECT mecascope_interne.auto_contact_paiement(r.id) AS data) pc ON true
 LEFT JOIN LATERAL (
 SELECT a.coordonnees FROM mecascope_interne.auto_preuves_dossiers a
 WHERE a.recherche_id=r.id AND a.phase IN ('depot','reprise_historique')
 ORDER BY CASE WHEN a.phase='depot' THEN 0 ELSE 1 END,a.id ASC LIMIT 1
 ) e ON true
 LEFT JOIN LATERAL (
 SELECT h.formule,h.statut FROM mecascope_interne.auto_recherches_humaines h
 WHERE h.recherche_id=r.id ORDER BY h.cree_le DESC LIMIT 1
 ) h ON true
 LEFT JOIN LATERAL (
 SELECT c.montant_centimes,c.statut FROM mecascope_interne.auto_commandes c
 WHERE c.recherche_id=r.id ORDER BY c.cree_le DESC LIMIT 1
 ) c ON true
 LEFT JOIN LATERAL (
 SELECT p.montant_total_centimes,p.statut,p.nombre_complements FROM mecascope_interne.auto_paniers p
 WHERE p.recherche_parent=r.id ORDER BY p.cree_le DESC LIMIT 1
 ) pan ON true
 ORDER BY r.cree_le DESC LIMIT greatest(1,least(coalesce(p_limite,200),500))
 ) q;
 RETURN data;
END $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_auto_dossier_v2(p_recherche uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE data jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (
 EXISTS(SELECT 1 FROM public.meca_admins a WHERE a.user_id=auth.uid())
 OR EXISTS(SELECT 1 FROM mecascope_interne.administrateurs a WHERE a.utilisateur=auth.uid())
 ) THEN RAISE EXCEPTION 'Accès administrateur requis' USING errcode='42501'; END IF;
 SELECT jsonb_build_object(
 'id',r.id,'utilisateur',r.utilisateur,'cree_le',r.cree_le,'modifie_le',r.modifie_le,
 'statut',r.statut,'criteres',r.criteres,'resultats',r.resultats,
 'coordonnees_actuelles',jsonb_build_object('nom',v.nom,'email',v.email,'telephone',v.telephone),
 'coordonnees_paiement',mecascope_interne.auto_contact_paiement(r.id),
 'preuves',COALESCE((SELECT jsonb_agg(jsonb_build_object('phase',a.phase,'enregistre_le',a.enregistre_le,
 'criteres',a.criteres,'coordonnees',a.coordonnees,'resultats',a.resultats) ORDER BY a.id ASC)
 FROM mecascope_interne.auto_preuves_dossiers a WHERE a.recherche_id=r.id),'[]'::jsonb),
 'commandes',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'montant_centimes',c.montant_centimes,
 'statut',c.statut,'cree_le',c.cree_le,'payee_le',c.payee_le) ORDER BY c.cree_le)
 FROM mecascope_interne.auto_commandes c WHERE c.recherche_id=r.id),'[]'::jsonb),
 'complements',COALESCE((SELECT jsonb_agg(
    jsonb_build_object('id',x.id,'recherche_complement',x.recherche_complement,
      'statut',x.statut,'prix_centimes',x.prix_centimes,
      'cree_le',x.cree_le,'payee_le',x.payee_le,
      'criteres',rc.criteres,'resultats',rc.resultats)
      ORDER BY x.cree_le)
    FROM mecascope_interne.auto_complements x
    LEFT JOIN mecascope_interne.recherches_autonomes rc ON rc.id=x.recherche_complement
    WHERE x.recherche_parent=r.id),'[]'::jsonb),
   'liens_verifies',COALESCE((SELECT jsonb_agg(
      jsonb_build_object('titre',li.titre,'url',li.url,'domaine',li.domaine,
      'pertinence_etoiles',li.pertinence_etoiles,'points_a_verifier',li.points_a_verifier,
      'reference_oem',li.reference_oem,'confirme_le',li.confirme_le)
      ORDER BY li.confirme_le)
      FROM mecascope_interne.auto_liens_verifies li WHERE li.recherche_id=r.id),'[]'::jsonb),
   'offres_humaines',COALESCE((SELECT jsonb_agg(
      jsonb_build_object('titre',oh.titre,'url',oh.url,'reference_oem',oh.reference_oem,
      'prix_piece_centimes',oh.prix_piece_centimes,'confirmation_compatibilite',oh.confirmation_compatibilite,
      'confirmation_disponibilite',oh.confirmation_disponibilite,'verifie_le',oh.verifie_le))
      FROM mecascope_interne.auto_human_offres oh
      JOIN mecascope_interne.auto_recherches_humaines hh ON hh.id=oh.recherche_humaine_id
      WHERE hh.recherche_id=r.id),'[]'::jsonb),
   'paniers',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'statut',p.statut,
 'montant_base_centimes',p.montant_base_centimes,'montant_total_centimes',p.montant_total_centimes,
 'nombre_complements',p.nombre_complements,'cree_le',p.cree_le,'payee_le',p.payee_le) ORDER BY p.cree_le)
 FROM mecascope_interne.auto_paniers p WHERE p.recherche_parent=r.id),'[]'::jsonb),
 'recherches_humaines',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',h.id,'formule',h.formule,
 'montant_centimes',h.montant_centimes,'statut',h.statut,'cree_le',h.cree_le,
 'express_option',h.express_option,'reservation_24h',h.reservation_24h,'instructions',h.instructions) ORDER BY h.cree_le)
 FROM mecascope_interne.auto_recherches_humaines h WHERE h.recherche_id=r.id),'[]'::jsonb)
 ) INTO data
 FROM mecascope_interne.recherches_autonomes r
 LEFT JOIN public.meca_auto_visiteurs v ON v.utilisateur=r.utilisateur
 WHERE r.id=p_recherche;
 IF data IS NULL THEN RAISE EXCEPTION 'Dossier introuvable' USING errcode='P0002'; END IF;
 RETURN data;
END $function$;

