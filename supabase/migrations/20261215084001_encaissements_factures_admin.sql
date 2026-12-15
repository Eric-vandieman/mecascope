-- Cash collected on confirmed invoices. No dossier state, invoice, or payment is modified.
create view mecascope_interne.factures_reglees_admin as
 select dossier_id, montant_centimes, regle_le,
 (regle_le at time zone 'Europe/Paris')::date jour,
 coalesce(reference_mensuelle,numero_stripe) reference
 from public.meca_factures_directes
 where statut='paid' and regle_le is not null and stripe_invoice_id is not null;
revoke all on mecascope_interne.factures_reglees_admin from public,anon,authenticated;

create function mecascope_interne.enrichir_dossiers_factures(p_rows jsonb)
returns jsonb language sql stable set search_path='' as $f$
 select coalesce(jsonb_agg(x.row || jsonb_build_object('factures_reglees_centimes',agg.centimes,
  'factures_reglees',agg.n,'derniere_facture_reglee_le',agg.t,'derniere_facture_reglee_reference',agg.ref) order by x.ord),'[]'::jsonb)
 from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) with ordinality x(row,ord)
 left join lateral (
  select coalesce(sum(f.montant_centimes),0) centimes,count(*) n,max(f.regle_le) t,
   (array_agg(f.reference order by f.regle_le desc nulls last))[1] ref
  from mecascope_interne.factures_reglees_admin f where f.dossier_id=(x.row->>'id')::uuid
 ) agg on true;
$f$;
revoke all on function mecascope_interne.enrichir_dossiers_factures(jsonb) from public,anon,authenticated;

create function public.meca_admin_reporting_encaissements()
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb; acc jsonb; counts jsonb;
begin
 -- This function authenticates the requester; never read financial rows first.
 base:=public.meca_admin_reporting();
 select jsonb_build_object(
   'factures_reglees_centimes',coalesce(sum(montant_centimes),0),
   'factures_reglees_mois_centimes',coalesce(sum(montant_centimes) filter(where jour>=date_trunc('month',now() at time zone 'Europe/Paris')::date),0),
   'factures_reglees_jour_centimes',coalesce(sum(montant_centimes) filter(where jour=(now() at time zone 'Europe/Paris')::date),0),
   'factures_reglees_total',count(*),
   'ca_unitaire_centimes',coalesce((base->>'ca_unitaire_centimes')::bigint,0)+coalesce(sum(montant_centimes),0)
 ) into acc from mecascope_interne.factures_reglees_admin;
 with events as (
  select id dossier,(initial_paid_at at time zone 'Europe/Paris')::date jour from public.meca_demandes_unitaires where initial_paid_at is not null
  union all select id,(solde_paid_at at time zone 'Europe/Paris')::date from public.meca_demandes_unitaires where solde_paid_at is not null
  union all select dossier_id,jour from mecascope_interne.factures_reglees_admin
 )
 select jsonb_build_object(
  'paiements_uniques_total',count(distinct dossier),
  'paiements_uniques_mois',count(distinct dossier) filter(where jour >= date_trunc('month',now() at time zone 'Europe/Paris')::date),
  'paiements_uniques_precedent',count(distinct dossier) filter(where jour >= (date_trunc('month',now() at time zone 'Europe/Paris')-interval '1 month')::date
   and jour < date_trunc('month',now() at time zone 'Europe/Paris')::date)
 ) into counts from events;
 return base || acc || counts || jsonb_build_object('dossiers',mecascope_interne.enrichir_dossiers_factures(base->'dossiers'));
end
$f$;

create function public.meca_admin_clients_encaissements()
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb:=public.meca_admin_fichier_clients();
begin
 return base || jsonb_build_object('dossiers',mecascope_interne.enrichir_dossiers_factures(base->'dossiers'));
end
$f$;
create function public.meca_admin_liste_encaissements(p_page integer,p_taille integer,p_recherche text,p_statut text,p_type text,p_kind text)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb:=public.meca_admin_demandes_page_intake(p_page,p_taille,p_recherche,p_statut,p_type,p_kind);
begin
 return base || jsonb_build_object('items',mecascope_interne.enrichir_dossiers_factures(base->'items'));
end
$f$;
create function public.meca_admin_archive_encaissements(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb:=public.meca_admin_dossier_archive(p_id);
begin
 if base is null then return null;end if;
 return mecascope_interne.enrichir_dossiers_factures(jsonb_build_array(base))->0;
end
$f$;
create function public.meca_admin_journal_encaissements(p_jours integer)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb:=public.meca_admin_stats_journalieres(p_jours); rows jsonb;
begin
 select coalesce(jsonb_agg(r.row || jsonb_build_object(
  'factures_reglees',coalesce(a.n,0),'factures_reglees_centimes',coalesce(a.centimes,0)) order by r.ord),'[]'::jsonb)
 into rows from jsonb_array_elements(base->'journal') with ordinality r(row,ord)
 left join (select jour,count(*) n,sum(montant_centimes) centimes from mecascope_interne.factures_reglees_admin group by jour) a
 on a.jour=(r.row->>'jour')::date;
 return base || jsonb_build_object('journal',rows);
end
$f$;
create function public.meca_admin_stats_encaissements()
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare base jsonb:=public.meca_admin_stats_completes(); rows jsonb; conv jsonb;
begin
 select coalesce(jsonb_agg(r.row || jsonb_build_object('factures_reglees',coalesce(a.n,0),
  'factures_reglees_centimes',coalesce(a.centimes,0)) order by r.ord),'[]'::jsonb)
 into rows from jsonb_array_elements(base->'mensuel') with ordinality r(row,ord)
 left join (select to_char(jour,'YYYY-MM') mois,count(*) n,sum(montant_centimes) centimes
  from mecascope_interne.factures_reglees_admin group by 1) a on a.mois=r.row->>'mois';
 select jsonb_build_object('dossiers_facture_reglee',count(distinct dossier_id),'factures_reglees',count(*),
  'factures_reglees_centimes',coalesce(sum(montant_centimes),0))
 into conv from mecascope_interne.factures_reglees_admin;
 return base || jsonb_build_object('mensuel',rows,'parcours',coalesce(base->'parcours','{}'::jsonb)||conv);
end
$f$;
revoke all on function public.meca_admin_reporting_encaissements(),public.meca_admin_clients_encaissements(),
 public.meca_admin_liste_encaissements(integer,integer,text,text,text,text),public.meca_admin_archive_encaissements(uuid),
 public.meca_admin_journal_encaissements(integer),public.meca_admin_stats_encaissements() from public,anon,authenticated;
grant execute on function public.meca_admin_reporting_encaissements(),public.meca_admin_clients_encaissements(),
 public.meca_admin_liste_encaissements(integer,integer,text,text,text,text),public.meca_admin_archive_encaissements(uuid),
 public.meca_admin_journal_encaissements(integer),public.meca_admin_stats_encaissements() to authenticated;
