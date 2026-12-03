-- Les visites v1 sont conservées en archive. Seule la nouvelle mesure alimente les rapports.
alter table public.meca_visites_site add column if not exists revision_mesure smallint not null default 1;
create or replace view public.meca_visites_site_v2 with (security_invoker = true) as
 select id, visiteur_hash, chemin, jour, visite_le from public.meca_visites_site where revision_mesure=2;
revoke all on public.meca_visites_site_v2 from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public.meca_admin_reporting()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare allowed boolean;
begin
 select exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
 or exists(select 1 from public.meca_admins where user_id=auth.uid()) into allowed;
 if not allowed then raise insufficient_privilege using message='Administration réservée';end if;
 return jsonb_build_object(
 'visiteurs_jour',(select count(distinct visiteur_hash) from public.meca_visites_site_v2 where jour=(now() at time zone 'Europe/Paris')::date),
 'visites_total',(select count(*) from public.meca_visites_site_v2),
 'visiteurs_uniques_total',(select count(distinct visiteur_hash) from public.meca_visites_site_v2 where jour >= date '2026-11-25'),
 'nouvelles_demandes',((select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='deposee' and questions_envoyees_le is null)+(select count(*) from public.meca_recherches where cloture_admin_le is null and statut='nouvelle')),
 'questions_en_attente',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='deposee' and questions_envoyees_le is not null and questions_reponse_client_le is null),
 'propositions_en_attente',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null),
 'clients_a_contacter_48h',(select count(*) from public.meca_demandes_unitaires d where d.supprime_admin_le IS NULL AND d.cloture_admin_le IS NULL AND d.statut='devis_envoye' AND d.devis_decision='en_attente' AND d.revision_demandee_le IS NULL AND d.devis_email_envoye_le IS NOT NULL AND d.devis_email_envoye_le <= now()-interval '48 hours' AND d.devis_email_ouverture_detectee_le IS NULL AND d.devis_page_consultee_le IS NULL AND d.initial_paid_at IS NULL AND d.solde_paid_at IS NULL AND d.initial_session IS NULL AND NOT EXISTS (SELECT 1 FROM public.meca_messages_dossiers m WHERE m.dossier_id=d.id AND m.auteur='client' AND m.cree_le>=d.devis_email_envoye_le)),
 'revisions_en_attente',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='devis_envoye' and revision_demandee_le is not null),
 'propositions_relance_24h',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and devis_envoye_le<=now()-interval '24 hours' and devis_envoye_le>now()-interval '48 hours'),
 'propositions_relance_48h',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and devis_envoye_le<=now()-interval '48 hours'),
 'recherches_en_cours',((select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='acompte_paye')+(select count(*) from public.meca_recherches where cloture_admin_le is null and statut in ('en_cours','recherche'))),
 'resultats_a_debloquer',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='reussite' and solde_paid_at is null),
 'urgences',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and initial_paid_at is not null and statut in ('acompte_paye','reussite') and express_option in ('24h','48h')),
 'paiements_uniques_mois',(select count(*) from public.meca_demandes_unitaires where initial_paid_at>=date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
 'paiements_uniques_precedent',(select count(*) from public.meca_demandes_unitaires where initial_paid_at>= (date_trunc('month',now() at time zone 'Europe/Paris')-interval '1 month') at time zone 'Europe/Paris' and initial_paid_at <date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
 'paiements_uniques_total',(select count(*) from public.meca_demandes_unitaires where initial_paid_at is not null),
 'unitaire_ciblee',(select count(*) from public.meca_demandes_unitaires where offre='ciblee' and initial_paid_at is not null),
 'unitaire_approfondie',(select count(*) from public.meca_demandes_unitaires where offre='approfondie' and initial_paid_at is not null),
 'unitaire_expert',(select count(*) from public.meca_demandes_unitaires where offre='expert' and initial_paid_at is not null),
 'paiements_initiaux',(select count(*) from public.meca_demandes_unitaires where initial_paid_at is not null),
 'paiements_soldes',(select count(*) from public.meca_demandes_unitaires where solde_paid_at is not null),
 'ca_unitaire_centimes',(select coalesce(sum(case when initial_paid_at is not null then coalesce(devis_acompte_personnalise_centimes,case offre when 'ciblee' then 1900 when 'approfondie' then 3900 when 'expert' then 6900 else 0 end) else 0 end+case when solde_paid_at is not null then coalesce(devis_total_personnalise_centimes-devis_acompte_personnalise_centimes,case offre when 'ciblee' then 2000 when 'approfondie' then 4000 when 'expert' then 8000 else 0 end) else 0 end + case when ((options_paiement_avance and initial_paid_at is not null) or (not options_paiement_avance and solde_paid_at is not null and express_validee)) then case express_option when '24h' then 5000 when '48h' then 2000 else 0 end else 0 end + case when (solde_paid_at is not null and reservation_validee) then 1000 else 0 end),0) from public.meca_demandes_unitaires),
 'abonnements_priorite',(select count(*) from public.meca_stripe_abonnements where plan='priorite' and statut='actif'),
 'abonnements_pro5',(select count(*) from public.meca_stripe_abonnements where plan='pro5' and statut='actif'),
 'abonnements_pro10',(select count(*) from public.meca_stripe_abonnements where plan='pro10' and statut='actif'),
 'abonnements_ca_centimes',(select coalesce(sum(case a.plan when 'priorite' then 2900 when 'pro5' then 34900 when 'pro10' then 64900 else 0 end),0) from public.meca_credit_operations o join public.meca_stripe_abonnements a on a.stripe_subscription_id=o.stripe_subscription_id),
 'dossiers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',reference,'contact',contact,'email',email,'telephone',telephone,'details',details,'proposition_texte',proposition_texte,'devis_version',devis_version,'devis_total_personnalise_centimes',devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',devis_acompte_personnalise_centimes,'qualification_ia',qualification_ia,'urgent',urgent,'garage_id',garage_id,'sans_plafond_confirme',sans_plafond_confirme,'devis_decision',devis_decision,'questions_envoyees_le',questions_envoyees_le,'questions_email_accepte_le',questions_email_accepte_le,'questions_lien_consulte_le',questions_lien_consulte_le,'questions_reponse_client_le',questions_reponse_client_le,'devis_envoye_le',devis_envoye_le,'devis_email_resend_id',devis_email_resend_id,'devis_email_envoye_le',devis_email_envoye_le,'devis_email_delivre_le',devis_email_delivre_le,'devis_email_delivre_confirme',devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',devis_email_delivre_verifie_le,'devis_page_consultee_le',devis_page_consultee_le,'devis_page_consultations',devis_page_consultations,'revision_demandee_le',revision_demandee_le,'revision_demande_details',revision_demande_details,'options_paiement_avance',options_paiement_avance,'statut',statut,'offre',offre,'express_option',express_option,'reservation_option',reservation_option,'initial_paid_at',initial_paid_at,'solde_paid_at',solde_paid_at,'cree_le',cree_le) order by cree_le desc),'[]'::jsonb) from (select * from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null order by cree_le desc limit 100) d)
 );
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_stats_completes()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 allowed boolean;
 start_day date := date '2026-11-25';
 today_paris date := (now() at time zone 'Europe/Paris')::date;
begin
 select exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
 or exists(select 1 from public.meca_admins where user_id=auth.uid()) into allowed;
 if not allowed then raise insufficient_privilege using message='Administration réservée'; end if;
 return jsonb_build_object(
 'depuis',start_day,
 'aujourdhui',today_paris,
 'frequentation_depuis',date '2026-12-03',
 'frequentation',(
  select jsonb_build_object(
   'uniques_aujourdhui',count(distinct visiteur_hash) filter(where jour=today_paris),
   'uniques_total',count(distinct visiteur_hash),
   'uniques_30j',count(distinct visiteur_hash) filter(where jour>=today_paris-29),
   'pages_aujourdhui',count(*) filter(where jour=today_paris),
   'pages_total',count(*),
   'pages_30j',count(*) filter(where jour>=today_paris-29),
   'pages_par_visiteur',round(count(*)::numeric/nullif(count(distinct visiteur_hash),0),2)
  ) from public.meca_visites_site_v2 where jour>=start_day
 ),
 'parcours',(
  select jsonb_build_object(
    'demandes',count(*),
    'devis_envoyes',count(*) filter(where devis_envoye_le is not null),
    'devis_acceptes',count(*) filter(where devis_accepte_le is not null or empreinte_autorisee_le is not null),
    'recherches_lancees',count(*) filter(where recherche_debut_le is not null),
    'resultats_verifies',count(*) filter(where resultat_verifie_le is not null),
    'resultats_acceptes',count(*) filter(where resultat_accepte_client_le is not null),
    'revisions',count(*) filter(where revision_demandee_le is not null),
    'devis_refuses',count(*) filter(where devis_refuse_le is not null)
   ) from public.meca_demandes_unitaires
   where (cree_le at time zone 'Europe/Paris')::date>=start_day
 ),
 'demandes_pro',(
  select count(*) from public.meca_recherches
  where (cree_le at time zone 'Europe/Paris')::date>=start_day
 ),
 'demandes_30j',(
  select count(*) from public.meca_demandes_unitaires
  where (cree_le at time zone 'Europe/Paris')::date>=greatest(start_day,today_paris-29)
 ),
 'mensuel',(
 select coalesce(jsonb_agg(jsonb_build_object(
  'mois',to_char(m.debut,'YYYY-MM'),
  'visiteurs_uniques',case when (m.debut+interval '1 month')::date > date '2026-12-03' then coalesce(v.uniques,0) end,
  'pages_vues',case when (m.debut+interval '1 month')::date > date '2026-12-03' then coalesce(v.vues,0) end,
  'demandes',coalesce(d.demandes,0),
  'devis_envoyes',coalesce(d.devis_envoyes,0),
  'devis_acceptes',coalesce(d.devis_acceptes,0),
  'recherches',coalesce(d.recherches,0),
  'resultats_acceptes',coalesce(d.resultats_acceptes,0)
 ) order by m.debut),'[]'::jsonb)
 from generate_series(date_trunc('month',start_day::timestamp),date_trunc('month',today_paris::timestamp),interval '1 month') m(debut)
 left join lateral (
  select count(distinct visiteur_hash) uniques,count(*) vues
  from public.meca_visites_site_v2
  where jour>=start_day and jour>=m.debut::date and jour<(m.debut+interval '1 month')::date
 ) v on true
 left join lateral (
  select count(*) demandes,
  count(*) filter(where devis_envoye_le is not null) devis_envoyes,
  count(*) filter(where devis_accepte_le is not null or empreinte_autorisee_le is not null) devis_acceptes,
  count(*) filter(where recherche_debut_le is not null) recherches,
  count(*) filter(where resultat_accepte_client_le is not null) resultats_acceptes
  from public.meca_demandes_unitaires
  where (cree_le at time zone 'Europe/Paris')::date>=start_day
   and cree_le >= m.debut at time zone 'Europe/Paris'
   and cree_le < (m.debut+interval '1 month') at time zone 'Europe/Paris'
 ) d on true
 )
 );
end
$function$
;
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
 from public.meca_visites_site_v2 v where v.jour >= greatest(today_paris-(p_jours-1),start_day) and v.jour<=today_paris group by v.jour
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
 where cree_le >= (greatest(today_paris-(p_jours-1),start_day)::timestamp at time zone 'Europe/Paris') group by 1
 ), auto_paie as (
 select jour,type,count(*)::int n,coalesce(sum(centimes),0)::bigint montant
 from (
 select (payee_le at time zone 'Europe/Paris')::date jour,'web' type,montant_centimes centimes from mecascope_interne.auto_commandes where payee_le is not null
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
 'visiteurs',case when j.jour>=date '2026-12-03' then coalesce(v.uniques,0) else null end,
 'pages',case when j.jour>=date '2026-12-03' then coalesce(v.vues,0) else null end,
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
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_stats_pages()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare allowed boolean;
begin
 select exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
 or exists(select 1 from public.meca_admins where user_id=auth.uid()) into allowed;
 if not allowed then raise insufficient_privilege using message='Administration réservée'; end if;
 return coalesce((
 select jsonb_agg(jsonb_build_object('chemin',chemin,'vues',vues,'visiteurs',visiteurs) order by vues desc,chemin)
 from (
 select chemin,count(*)::int as vues,count(distinct visiteur_hash)::int as visiteurs
 from public.meca_visites_site_v2
 group by chemin
 ) p
 ),'[]'::jsonb);
end $function$
;

