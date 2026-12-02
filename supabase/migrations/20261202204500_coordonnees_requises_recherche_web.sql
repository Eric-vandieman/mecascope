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
 -- Bloquer la création d'une recherche web anonyme ou incomplète.
 -- Le verrou conserve les mêmes coordonnées jusqu'à la capture du dépôt.
 select btrim(v.nom),lower(btrim(v.email)),coalesce(btrim(v.telephone),'')
 into v_nom,v_email,v_tel from public.meca_auto_visiteurs v
 where v.utilisateur=auth.uid() FOR SHARE;
 if not found or length(coalesce(v_nom,'')) not between 2 and 120
   or length(coalesce(v_email,'')) not between 5 and 254
   or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
   or v_email ~ '@sessions[.]mecascope[.]fr$'
 then raise exception 'Renseignez votre nom et une adresse e-mail valide avant de lancer la recherche.' USING errcode='22023';end if;
 -- Deux coordonnées différentes ne doivent pas partager la même preuve de dépôt.
 v_cle:=encode(sha256(convert_to(jsonb_build_array(p_empreinte,v_nom,v_email,v_tel)::text,'UTF8')),'hex');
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

