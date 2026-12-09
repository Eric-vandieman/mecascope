CREATE OR REPLACE FUNCTION public.meca_admin_demandes_page_intake(p_page integer DEFAULT 1, p_taille integer DEFAULT 20, p_recherche text DEFAULT ''::text, p_statut text DEFAULT 'tous'::text, p_type text DEFAULT 'tous'::text, p_kind text DEFAULT 'tous'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page integer:=greatest(1,least(coalesce(p_page,1),100000)); v_size integer:=greatest(1,least(coalesce(p_taille,20),100)); v_result jsonb;
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege using message='Administration réservée';end if;
 with unified as (
 select d.id,d.reference,d.contact,d.email,d.telephone,d.details,d.statut,d.offre,d.cree_le,d.devis_decision,d.devis_envoye_le,d.initial_paid_at,d.solde_paid_at,d.urgent,d.questions_envoyees_le,d.questions_email_accepte_le,d.questions_lien_consulte_le,d.questions_reponse_client_le,(case when d.garage_id is null then 'particulier' else 'professionnel_unitaire' end)::text as type_dossier,d.garage_id,d.cloture_admin_le,d.revision_demandee_le,jsonb_build_object('proposition_texte',d.proposition_texte,'devis_version',d.devis_version,'devis_email_resend_id',d.devis_email_resend_id,'devis_email_envoye_le',d.devis_email_envoye_le,'devis_email_delivre_le',d.devis_email_delivre_le,'devis_email_delivre_confirme',d.devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',d.devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',d.devis_email_delivre_verifie_le,'devis_page_consultee_le',d.devis_page_consultee_le,'devis_page_consultations',d.devis_page_consultations,'devis_total_personnalise_centimes',d.devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',d.devis_acompte_personnalise_centimes,'qualification_ia',d.qualification_ia,'revision_demandee_le',d.revision_demandee_le,'revision_demande_details',d.revision_demande_details,'sans_plafond_confirme',d.sans_plafond_confirme,'options_paiement_avance',d.options_paiement_avance,'express_option',d.express_option,'reservation_option',d.reservation_option) as payload
 from public.meca_demandes_unitaires d where d.supprime_admin_le is null
 union all
 select r.id,'PRO-'||left(r.id::text,8),coalesce(g.nom,g.contact,'Professionnel'),u.email,g.telephone,
 jsonb_build_object('brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece,'budget',r.budget),
 r.statut,null::text,r.cree_le,null::text,null::timestamptz,null::timestamptz,null::timestamptz,false,null::timestamptz,null::timestamptz,null::timestamptz,null::timestamptz, 'professionnel',r.garage_id,r.cloture_admin_le,null::timestamptz,'{}'::jsonb
 from public.meca_recherches r left join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id
 ), filtered as (
 select * from unified
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and cloture_admin_le is null)) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and details->>'_meca_intake_kind'='vehicle') or (p_kind='part' and details->>'_meca_intake_kind' is distinct from 'vehicle'))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and (p_statut<>'deposee' or questions_envoyees_le is null)) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$;
REVOKE ALL ON FUNCTION public.meca_admin_demandes_page_intake(integer,integer,text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.meca_admin_demandes_page_intake(integer,integer,text,text,text,text) TO authenticated;

-- Series of requests actually filed; one record per dossier, not searches/visits.
CREATE FUNCTION public.meca_admin_stats_demandes_types(p_jours integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare jour_fin date:=(now() at time zone 'Europe/Paris')::date;
  jour_debut date; premier_jour date:=date '2026-11-25';
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise insufficient_privilege;end if;
 if p_jours not in (7,15,30,60,90,180,365) or p_jours is null then raise exception 'Période non autorisée';end if;
 jour_debut:=greatest(jour_fin-(p_jours-1),premier_jour);
 return jsonb_build_object('depuis',premier_jour,'aujourdhui',jour_fin,'journal',coalesce((
  with entries as (
   select d.cree_le, (d.details->>'_meca_intake_kind' is not distinct from 'vehicle') as vehicule
   from public.meca_demandes_unitaires d
   where d.cree_le >= (jour_debut::timestamp at time zone 'Europe/Paris')
   and d.cree_le < ((jour_fin+1)::timestamp at time zone 'Europe/Paris')
   union all
   select p.cree_le,false
   from public.meca_recherches p
   where p.cree_le >= (jour_debut::timestamp at time zone 'Europe/Paris')
   and p.cree_le < ((jour_fin+1)::timestamp at time zone 'Europe/Paris')
  ), counts as (
   select (cree_le at time zone 'Europe/Paris')::date j,
     count(*) filter(where not vehicule) pieces,count(*) filter(where vehicule) vehicules
   from entries group by 1
  )
  select jsonb_agg(jsonb_build_object('jour',jour_debut+g.i,'demandes_pieces',coalesce(c.pieces,0),
   'demandes_vehicules',coalesce(c.vehicules,0)) order by g.i)
  from generate_series(0,jour_fin-jour_debut) g(i) left join counts c on c.j=jour_debut+g.i
 ),'[]'::jsonb));
end $function$;
REVOKE ALL ON FUNCTION public.meca_admin_stats_demandes_types(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meca_admin_stats_demandes_types(integer) TO authenticated;
