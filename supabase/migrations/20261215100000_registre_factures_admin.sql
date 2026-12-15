-- Registre des vraies factures émises. Ne modifie ni dossiers ni encaissements.
create table if not exists mecascope_interne.factures_reglees_vues (
 utilisateur uuid not null references auth.users(id) on delete cascade,
 facture_id uuid not null references public.meca_factures_directes(id) on delete cascade,
 vu_le timestamptz not null default now(),
 primary key (utilisateur,facture_id)
);
alter table mecascope_interne.factures_reglees_vues enable row level security;
revoke all on mecascope_interne.factures_reglees_vues from public, anon, authenticated;

create or replace function mecascope_interne.dossier_facturation_terminee(p_id uuid,p_kind text)
 returns boolean language sql stable set search_path='' as $f$
 select exists(
  select 1 from public.meca_factures_directes f
  where f.dossier_id=p_id and f.statut='paid' and f.regle_le is not null and f.stripe_invoice_id is not null
   and (f.vehicule_etape='vehicule_solde' or f.inspection_etape='solde'
     or (f.vehicule_etape is null and f.inspection_etape is null and coalesce(p_kind,'part') not in ('vehicle','inspection')
       and coalesce(f.document_data->>'advance','false')<>'true'))
 ) and not exists(
  select 1 from public.meca_factures_directes f
  where f.dossier_id=p_id and f.stripe_invoice_id is not null and f.statut in ('open','uncollectible')
 );
$f$;
revoke all on function mecascope_interne.dossier_facturation_terminee(uuid,text) from public,anon,authenticated;

create or replace function public.meca_admin_registre_factures(p_operation text,p_id uuid,p_page int,p_recherche text,p_statut text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare
 uid uuid:=auth.uid();
 page_no int:=greatest(1,least(coalesce(p_page,1),100000));
 term text:=left(btrim(coalesce(p_recherche,'')),120);
 result jsonb;
 unread bigint;
begin
 if uid is null or not public.meca_push_is_admin() then raise insufficient_privilege using message='Administration réservée';end if;
 if p_operation is null or p_operation not in ('list','count','seen') then raise invalid_parameter_value;end if;
 if p_operation='seen' then
  insert into mecascope_interne.factures_reglees_vues(utilisateur,facture_id)
   select uid,f.id from public.meca_factures_directes f where f.id=p_id and f.statut='paid' and f.regle_le is not null and f.stripe_invoice_id is not null
   on conflict do nothing;
 end if;
 select count(*) into unread from public.meca_factures_directes f
 where f.statut='paid' and f.regle_le is not null and f.stripe_invoice_id is not null and not exists(select 1 from mecascope_interne.factures_reglees_vues v where v.utilisateur=uid and v.facture_id=f.id);
 if p_operation<>'list' then return jsonb_build_object('unread',unread);end if;
 with eligible as (
  select f.id, case when d.supprime_admin_le is null then d.id end dossier_id, f.reference_dossier,
   coalesce(nullif(d.contact,''),nullif(f.nom_facturation,''),'Client') client,
   f.reference_mensuelle,f.numero_stripe,f.libelle,f.statut,f.montant_centimes,f.emission_stripe_le,f.envoye_le,
   f.regle_le,f.pdf_envoye_le,f.vehicule_etape,f.inspection_etape,
   (f.document_data->>'version'='1') pdf_marque,
   coalesce(f.document_data->>'advance','false')='true' acompte_document,
   nullif(f.document_data->>'quote_reference','') devis_reference,q.envoi_confirme_le devis_envoye_le,
   a.recu_le avis_recu_le,
   coalesce(f.statut='paid' and f.regle_le is not null and v.facture_id is null,false) non_lue
  from public.meca_factures_directes f
  left join public.meca_demandes_unitaires d on d.id=f.dossier_id
  left join mecascope_interne.references_devis q on q.dossier_id=f.dossier_id
    and q.reference_devis=f.document_data->>'quote_reference'
  left join public.meca_avis_facturation a on a.facture_id=f.id and a.dossier_id=f.dossier_id and d.supprime_admin_le is null
  left join mecascope_interne.factures_reglees_vues v on v.facture_id=f.id and v.utilisateur=uid
  where f.stripe_invoice_id is not null
   and (f.emission_stripe_le is not null or f.numero_stripe is not null or f.envoye_le is not null or f.regle_le is not null)
   and (p_statut is null or p_statut='tous' or
    (p_statut='paid' and f.statut='paid' and f.regle_le is not null) or
    (p_statut='open' and f.statut='open'))
   and (term='' or strpos(lower(concat_ws(' ',d.contact,f.nom_facturation,f.libelle,f.reference_dossier,
     f.reference_mensuelle,f.numero_stripe,f.document_data->>'quote_reference')),lower(term))>0)
 ), page_rows as (
  select * from eligible order by coalesce(regle_le,emission_stripe_le,envoye_le) desc nulls last,id desc
  limit 25 offset (page_no-1)*25
 )
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(r) order by coalesce(regle_le,emission_stripe_le,envoye_le) desc nulls last,id desc) from page_rows r),'[]'::jsonb),
  'pages',greatest(1,ceil((select count(*) from eligible)/25.0)::int),'total',(select count(*) from eligible),'unread',unread,
  'selected',(select to_jsonb(e) from eligible e where e.id=p_id))
 into result;
 return result;
end $f$;
revoke all on function public.meca_admin_registre_factures(text,uuid,int,text,text) from public,anon;
grant execute on function public.meca_admin_registre_factures(text,uuid,int,text,text) to authenticated;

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
 select unified.*,invoice_hits.facture_references,quote_hits.reference_devis as devis_recherche from unified left join invoice_hits on invoice_hits.dossier_id=unified.id left join quote_hits on quote_hits.dossier_id=unified.id
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and (cloture_admin_le is null or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null))) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and statut<>'prospect' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and statut<>'prospect' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and (p_statut<>'deposee' or questions_envoyees_le is null)) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by (statut='prospect') desc,case when statut='prospect' then nullif(details->>'_meca_prospect_followup_on','') end asc nulls last,cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by (p.statut='prospect') desc,case when p.statut='prospect' then nullif(p.details->>'_meca_prospect_followup_on','') end asc nulls last,p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$;

CREATE OR REPLACE FUNCTION mecascope_interne.enrichir_dossiers_factures(p_rows jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(x.row || jsonb_build_object('factures_reglees_centimes',agg.centimes,
  'facture_terminee',mecascope_interne.dossier_facturation_terminee((x.row->>'id')::uuid,x.row->'details'->>'_meca_intake_kind'),
  'factures_reglees',agg.n,'derniere_facture_reglee_le',agg.t,'derniere_facture_reglee_reference',agg.ref) order by x.ord),'[]'::jsonb)
 from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) with ordinality x(row,ord)
 left join lateral (
  select coalesce(sum(f.montant_centimes),0) centimes,count(*) n,max(f.regle_le) t,
   (array_agg(f.reference order by f.regle_le desc nulls last))[1] ref
  from mecascope_interne.factures_reglees_admin f where f.dossier_id=(x.row->>'id')::uuid
 ) agg on true;
$function$;
