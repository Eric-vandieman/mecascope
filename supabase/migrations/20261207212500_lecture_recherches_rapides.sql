-- Lecture administrateur uniquement : même sélection documentaire que l’aperçu client.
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
   'liens_client',case when r.statut='terminee' then (
    select count(*) from mecascope_interne.auto_selection_documentaire(r.criteres,r.resultats,
     coalesce(etat.statut='payee',false) and coalesce(r.resultats->>'moteur_revision','')<>'auto2-oem-exact-v1')
   ) else 0 end,
   'commande_statut',etat.statut,
   'session_stripe_enregistree',etat.session_stripe,
   'validation_interne_verrouillee',coalesce(c.stripe_session_id is not null,false) or coalesce(extra.statut='payee',false)
  ) obj
  from mecascope_interne.recherches_autonomes r
  left join mecascope_interne.auto_offres_verifiees o on o.recherche_id=r.id
  left join mecascope_interne.auto_commandes c on c.recherche_id=r.id and c.utilisateur=r.utilisateur
  left join lateral (
   select case when panier.statut='remboursee' or principale.statut='remboursee'
      then 'remboursee' when panier.statut='payee' and principale.statut='payee'
       and extra.statut='payee' and panier.stripe_payment_intent_id=principale.stripe_payment_intent_id
      then 'payee' when panier.statut='en_attente' then 'en_attente' end statut,
    panier.stripe_session_id is not null session_stripe
   from mecascope_interne.auto_complements extra
   join mecascope_interne.auto_paniers panier on panier.recherche_parent=extra.recherche_parent
    and panier.utilisateur=extra.utilisateur
   join mecascope_interne.auto_commandes principale on principale.id=panier.commande_principale
    and principale.utilisateur=extra.utilisateur and principale.recherche_id=extra.recherche_parent
   where extra.recherche_complement=r.id and extra.utilisateur=r.utilisateur
   order by panier.cree_le desc,panier.id desc limit 1
  ) extra on c.id is null
  cross join lateral (select coalesce(c.statut,extra.statut) statut,
    case when c.id is not null then c.stripe_session_id is not null
      else coalesce(extra.session_stripe,false) end session_stripe) etat
  where not exists(select 1 from mecascope_interne.auto_recherches_exclues_stats x where x.recherche_id=r.id)
   and r.cree_le>=p_jour::timestamp at time zone 'Europe/Paris'
   and r.cree_le<(p_jour+1)::timestamp at time zone 'Europe/Paris'
  order by r.cree_le desc,r.id desc limit 25 offset (p_page-1)*25
 ) x;
 return data;
end $function$;

REVOKE ALL ON FUNCTION public.meca_admin_auto_recherches_jour(date,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meca_admin_auto_recherches_jour(date,integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
