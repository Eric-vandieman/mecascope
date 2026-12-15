CREATE OR REPLACE FUNCTION public.meca_admin_reporting_encaissements()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare base jsonb; acc jsonb; counts jsonb; unit_month bigint;
 month_start timestamptz:=date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris';
 month_end timestamptz:=(date_trunc('month',now() at time zone 'Europe/Paris')+interval '1 month') at time zone 'Europe/Paris';
begin
 -- This function authenticates the requester; never read financial rows first.
 base:=public.meca_admin_reporting();
 select jsonb_build_object(
   'factures_reglees_centimes',coalesce(sum(montant_centimes),0),
   'factures_reglees_mois_centimes',coalesce(sum(montant_centimes) filter(where regle_le>=month_start and regle_le<month_end),0),
   'factures_reglees_jour_centimes',coalesce(sum(montant_centimes) filter(where jour=(now() at time zone 'Europe/Paris')::date),0),
   'factures_reglees_total',count(*),
   'ca_unitaire_centimes',coalesce((base->>'ca_unitaire_centimes')::bigint,0)+coalesce(sum(montant_centimes),0)
 ) into acc from mecascope_interne.factures_reglees_admin;
 -- Ventile les encaissements historiques selon la date du versement, pas du dossier.
 select coalesce(sum(case when d.mode_paiement='paiement_direct' then
    case when d.initial_paid_at>=month_start and d.initial_paid_at<month_end and d.details->>'_meca_devis_rembourse_le' is null
         then coalesce(d.devis_total_personnalise_centimes,0) else 0 end
  else
    case when d.initial_paid_at>=month_start and d.initial_paid_at<month_end
         then coalesce(d.devis_acompte_personnalise_centimes,case d.offre when 'ciblee' then 1900 when 'approfondie' then 3900 when 'expert' then 6900 else 0 end) else 0 end
   +case when d.solde_paid_at>=month_start and d.solde_paid_at<month_end
         then coalesce(d.devis_total_personnalise_centimes-d.devis_acompte_personnalise_centimes,case d.offre when 'ciblee' then 2000 when 'approfondie' then 4000 when 'expert' then 8000 else 0 end) else 0 end
   +case when (d.options_paiement_avance and d.initial_paid_at>=month_start and d.initial_paid_at<month_end)
      or (not d.options_paiement_avance and d.express_validee and d.solde_paid_at>=month_start and d.solde_paid_at<month_end)
      then case d.express_option when '24h' then 5000 when '48h' then 2000 else 0 end else 0 end
   +case when d.reservation_validee and d.solde_paid_at>=month_start and d.solde_paid_at<month_end then 1000 else 0 end
  end),0)
 into unit_month
 from public.meca_demandes_unitaires d
 where (d.initial_paid_at>=month_start and d.initial_paid_at<month_end)
    or (d.solde_paid_at>=month_start and d.solde_paid_at<month_end);
 acc:=acc||jsonb_build_object('ca_unitaire_mois_centimes',unit_month+coalesce((acc->>'factures_reglees_mois_centimes')::bigint,0));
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
$function$;
