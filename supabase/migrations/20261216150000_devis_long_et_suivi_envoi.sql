-- Le devis complet reste conservé et envoyé, la conversation n'en garde qu'un extrait si nécessaire.
create or replace function public.meca_consigne_proposition_messagerie()
returns trigger language plpgsql security definer set search_path='' as $f$
declare extrait text;
begin
 if new.statut='devis_envoye' and new.proposition_texte is not null and trim(new.proposition_texte)<>''
 and (old.statut is distinct from 'devis_envoye' or old.proposition_texte is distinct from new.proposition_texte) then
  extrait:=new.proposition_texte;
  if char_length(extrait)>3000 then
   extrait:=left(extrait,2800)||E'\n\n[Extrait : le devis intégral et ses options sont consultables dans le dossier.]';
  end if;
  insert into public.meca_messages_dossiers(dossier_id,auteur,contenu)
  values(new.id,'administrateur',extrait);
 end if;
 return new;
end
$f$;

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
 'visiteurs_jour',(select count(distinct visiteur_hash) from public.meca_visites_site where jour=(now() at time zone 'Europe/Paris')::date),
 'visites_total',(select count(*) from public.meca_visites_site),
 'visiteurs_uniques_total',(select count(distinct visiteur_hash) from public.meca_visites_site where jour >= date '2026-11-25'),
 'nouvelles_demandes',((select count(*) from public.meca_demandes_unitaires d where d.supprime_admin_le is null and d.cloture_admin_le is null and ((d.statut='deposee' and d.questions_envoyees_le is null) or (d.statut='devis_envoye' and d.devis_decision='en_attente' and d.devis_email_envoye_le is null and d.details->>'_meca_ordre_mission'='true')) and mecascope_interne.suivi_demande_client(d.id) is null and not mecascope_interne.dossier_facturation_terminee(d.id,d.details->>'_meca_intake_kind'))+(select count(*) from public.meca_recherches r where r.cloture_admin_le is null and r.statut='nouvelle' and mecascope_interne.suivi_demande_client(r.id) is null)),
 'questions_en_attente',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='deposee' and questions_envoyees_le is not null and questions_reponse_client_le is null),
 'propositions_en_attente',(select count(*) from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (details->>'_meca_ordre_mission' is distinct from 'true' or devis_email_envoye_le is not null)),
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
 'ca_unitaire_centimes',(select coalesce(sum(case when mode_paiement='paiement_direct' then case when initial_paid_at is not null and details->>'_meca_devis_rembourse_le' is null then coalesce(devis_total_personnalise_centimes,0) else 0 end else (case when initial_paid_at is not null then coalesce(devis_acompte_personnalise_centimes,case offre when 'ciblee' then 1900 when 'approfondie' then 3900 when 'expert' then 6900 else 0 end) else 0 end+case when solde_paid_at is not null then coalesce(devis_total_personnalise_centimes-devis_acompte_personnalise_centimes,case offre when 'ciblee' then 2000 when 'approfondie' then 4000 when 'expert' then 8000 else 0 end) else 0 end + case when ((options_paiement_avance and initial_paid_at is not null) or (not options_paiement_avance and solde_paid_at is not null and express_validee)) then case express_option when '24h' then 5000 when '48h' then 2000 else 0 end else 0 end + case when (solde_paid_at is not null and reservation_validee) then 1000 else 0 end) end),0) from public.meca_demandes_unitaires),
 'factures_vehicule_reglees_centimes',(select coalesce(sum(montant_centimes),0) from public.meca_factures_directes where vehicule_etape is not null and statut='paid'),
 'abonnements_priorite',(select count(*) from public.meca_stripe_abonnements where plan='priorite' and statut='actif'),
 'abonnements_pro5',(select count(*) from public.meca_stripe_abonnements where plan='pro5' and statut='actif'),
 'abonnements_pro10',(select count(*) from public.meca_stripe_abonnements where plan='pro10' and statut='actif'),
 'abonnements_ca_centimes',(select coalesce(sum(case a.plan when 'priorite' then 2900 when 'pro5' then 34900 when 'pro10' then 64900 else 0 end),0) from public.meca_credit_operations o join public.meca_stripe_abonnements a on a.stripe_subscription_id=o.stripe_subscription_id),
 'dossiers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'suivi_client',mecascope_interne.suivi_demande_client(id),'reference',reference,'contact',contact,'email',email,'telephone',telephone,'details',details,'proposition_texte',proposition_texte,'devis_version',devis_version,'devis_total_personnalise_centimes',devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',devis_acompte_personnalise_centimes,'qualification_ia',qualification_ia,'urgent',urgent,'garage_id',garage_id,'sans_plafond_confirme',sans_plafond_confirme,'devis_decision',devis_decision,'questions_envoyees_le',questions_envoyees_le,'questions_email_accepte_le',questions_email_accepte_le,'questions_lien_consulte_le',questions_lien_consulte_le,'questions_reponse_client_le',questions_reponse_client_le,'devis_envoye_le',devis_envoye_le,'devis_email_resend_id',devis_email_resend_id,'devis_email_envoye_le',devis_email_envoye_le,'devis_email_delivre_le',devis_email_delivre_le,'devis_email_delivre_confirme',devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',devis_email_delivre_verifie_le,'devis_page_consultee_le',devis_page_consultee_le,'devis_page_consultations',devis_page_consultations,'revision_demandee_le',revision_demandee_le,'revision_demande_details',revision_demande_details,'options_paiement_avance',options_paiement_avance,'statut',statut,'offre',offre,'express_option',express_option,'reservation_option',reservation_option,'initial_paid_at',initial_paid_at,'solde_paid_at',solde_paid_at,'cree_le',cree_le) order by cree_le desc),'[]'::jsonb) from (select * from public.meca_demandes_unitaires where supprime_admin_le is null and cloture_admin_le is null order by cree_le desc limit 100) d)
 );
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_demandes_page_intake(p_page integer DEFAULT 1, p_taille integer DEFAULT 20, p_recherche text DEFAULT ''::text, p_statut text DEFAULT 'tous'::text, p_type text DEFAULT 'tous'::text, p_kind text DEFAULT 'tous'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page integer:=greatest(1,least(coalesce(p_page,1),100000)); v_size integer:=greatest(1,least(coalesce(p_taille,20),100)); v_result jsonb;
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege using message='Administration réservée';end if;
 with invoice_hits as (
 select f.dossier_id, string_agg(coalesce(f.reference_mensuelle,f.numero_stripe), ', ' order by f.emission_stripe_le desc) as facture_references
 from public.meca_factures_directes f
 where upper(trim(coalesce(p_recherche,'')))<>'' and (
   f.reference_mensuelle=regexp_replace(upper(trim(p_recherche)),'^MS[ -]?','MS-') or upper(f.numero_stripe)=upper(trim(p_recherche)))
 group by f.dossier_id
 ), quote_hits as (
 select dossier_id,reference_devis from mecascope_interne.references_devis where envoi_confirme_le is not null and reference_devis=regexp_replace(upper(trim(coalesce(p_recherche,''))),'^MS[ -]?','MS-')
 ), unified as (
 select d.id,d.reference,d.contact,d.email,d.telephone,d.details,d.statut,d.offre,d.cree_le,d.devis_decision,d.devis_envoye_le,d.initial_paid_at,d.solde_paid_at,d.urgent,d.questions_envoyees_le,d.questions_email_accepte_le,d.questions_lien_consulte_le,d.questions_reponse_client_le,(case when d.garage_id is null then 'particulier' else 'professionnel_unitaire' end)::text as type_dossier,d.garage_id,d.cloture_admin_le,d.revision_demandee_le,jsonb_build_object('proposition_texte',d.proposition_texte,'devis_version',d.devis_version,'devis_email_resend_id',d.devis_email_resend_id,'devis_email_envoye_le',d.devis_email_envoye_le,'devis_email_delivre_le',d.devis_email_delivre_le,'devis_email_delivre_confirme',d.devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',d.devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',d.devis_email_delivre_verifie_le,'devis_page_consultee_le',d.devis_page_consultee_le,'devis_page_consultations',d.devis_page_consultations,'devis_total_personnalise_centimes',d.devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',d.devis_acompte_personnalise_centimes,'qualification_ia',d.qualification_ia,'revision_demandee_le',d.revision_demandee_le,'revision_demande_details',d.revision_demande_details,'sans_plafond_confirme',d.sans_plafond_confirme,'options_paiement_avance',d.options_paiement_avance,'express_option',d.express_option,'reservation_option',d.reservation_option) as payload
 from public.meca_demandes_unitaires d where d.supprime_admin_le is null
 and not mecascope_interne.dossier_facturation_terminee(d.id,d.details->>'_meca_intake_kind')
 union all
 select r.id,'PRO-'||left(r.id::text,8),coalesce(g.nom,g.contact,'Professionnel'),u.email,g.telephone,
 jsonb_build_object('brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece,'budget',r.budget),
 r.statut,null::text,r.cree_le,null::text,null::timestamptz,null::timestamptz,null::timestamptz,false,null::timestamptz,null::timestamptz,null::timestamptz,null::timestamptz, 'professionnel',r.garage_id,r.cloture_admin_le,null::timestamptz,'{}'::jsonb
 from public.meca_recherches r left join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id
 ), filtered as (
 select unified.*,invoice_hits.facture_references,quote_hits.reference_devis as devis_recherche,suivi.etat as suivi_client from unified cross join lateral (select mecascope_interne.suivi_demande_client(unified.id) as etat) suivi left join invoice_hits on invoice_hits.dossier_id=unified.id left join quote_hits on quote_hits.dossier_id=unified.id
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and (cloture_admin_le is null or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null))) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and statut<>'prospect' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and statut<>'prospect' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and p_statut<>'deposee') or (p_statut='deposee' and suivi.etat is null and ((statut='deposee' and questions_envoyees_le is null) or (statut='devis_envoye' and devis_decision='en_attente' and payload->>'devis_email_envoye_le' is null and details->>'_meca_ordre_mission'='true') or (type_dossier='professionnel' and statut='nouvelle'))) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by (statut='prospect') desc,case when statut='prospect' then nullif(details->>'_meca_prospect_followup_on','') end asc nulls last,cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by (p.statut='prospect') desc,case when p.statut='prospect' then nullif(p.details->>'_meca_prospect_followup_on','') end asc nulls last,p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$;
