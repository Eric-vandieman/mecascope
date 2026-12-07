-- Cohorte historique intacte. Mesure des soumissions postérieure au déploiement.
create table if not exists mecascope_interne.auto_tentatives_web (
 id uuid primary key,
 cree_le timestamptz not null default now(),
 etape text not null check (etape in ('session_prete','session_echec','criteres_refuses','reservation_echec','nouvelle','reutilisee'))
);
create index if not exists auto_tentatives_web_jour_idx on mecascope_interne.auto_tentatives_web(cree_le);
alter table mecascope_interne.auto_tentatives_web enable row level security;
revoke all on mecascope_interne.auto_tentatives_web from public, anon, authenticated;

create or replace function public.meca_auto_mesurer_tentative(p_tentative uuid, p_etape text)
returns void language plpgsql security definer set search_path to '' as $$
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
 if p_etape not in ('session_prete','session_echec','criteres_refuses','reservation_echec','nouvelle','reutilisee') or p_etape is null then
  raise exception 'Étape de mesure inconnue';
 end if;
 insert into mecascope_interne.auto_tentatives_web as t(id,etape) values(p_tentative,p_etape)
 on conflict(id) do update set etape=excluded.etape
  where t.etape in ('session_prete','session_echec','criteres_refuses','reservation_echec')
    and excluded.etape in ('criteres_refuses','reservation_echec','nouvelle','reutilisee')
    and t.cree_le>=now()-interval '15 minutes';
end $$;
revoke all on function public.meca_auto_mesurer_tentative(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_auto_mesurer_tentative(uuid,text) to service_role;

create or replace function public.meca_admin_auto_tentatives_journalieres(p_jours integer)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare debut date := date '2026-12-07'; aujourd_hui date := (now() at time zone 'Europe/Paris')::date;
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege; end if;
 if p_jours not in (7,15,30,60,90,180,365) or p_jours is null then raise exception 'Période non autorisée';end if;
 return jsonb_build_object('depuis',debut,'journal',coalesce((
  with stats as (
   select (cree_le at time zone 'Europe/Paris')::date jour,
   count(*) n,
   count(*) filter(where etape='reutilisee') reutilisees,
   count(*) filter(where etape in ('session_echec','criteres_refuses','reservation_echec')) blocages,
   count(*) filter(where etape='session_prete') suite_absente
   from mecascope_interne.auto_tentatives_web
   where cree_le >= (greatest(debut,aujourd_hui-(p_jours-1))::timestamp at time zone 'Europe/Paris')
   group by 1
  ) select jsonb_agg(jsonb_build_object('jour',aujourd_hui-i,
   'auto_tentatives',coalesce(s.n,0),'auto_reutilisees',coalesce(s.reutilisees,0),
   'auto_blocages',coalesce(s.blocages,0),'auto_sans_suite_mesuree',coalesce(s.suite_absente,0))
   order by i)
  from generate_series(0,p_jours-1) i left join stats s on s.jour=aujourd_hui-i
  where aujourd_hui-i>=debut
 ),'[]'::jsonb));
end $$;
revoke all on function public.meca_admin_auto_tentatives_journalieres(integer) from public,anon;
grant execute on function public.meca_admin_auto_tentatives_journalieres(integer) to authenticated;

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
 return jsonb_build_object('id',i,'statut','en_cours','cache',false,'nouvelle',true);
end $function$;

create or replace function public.meca_auto_recherche_reserver_interne(p_criteres jsonb,p_empreinte text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare reservation jsonb;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 reservation:=public.meca_auto_recherche_reserver(p_criteres,p_empreinte);
 -- Ne jamais retirer un dossier historique rejoué depuis le cache.
 if reservation->>'nouvelle'='true' then
  insert into mecascope_interne.auto_recherches_exclues_stats(recherche_id,motif)
  values((reservation->>'id')::uuid,'Navigateur explicitement exclu des statistiques Mécascope')
  on conflict(recherche_id) do nothing;
 end if;
 return reservation;
end $$;
revoke all on function public.meca_auto_recherche_reserver_interne(jsonb,text) from public,anon;
grant execute on function public.meca_auto_recherche_reserver_interne(jsonb,text) to authenticated;
notify pgrst, 'reload schema';
