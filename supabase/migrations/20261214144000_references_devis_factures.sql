alter table public.meca_factures_directes drop constraint meca_factures_reference_mensuelle_format;
alter table public.meca_factures_directes add constraint meca_factures_reference_mensuelle_format
 check(reference_mensuelle is null or reference_mensuelle~'^MS-F?[0-9]{7,}$');
create table mecascope_interne.references_devis (
 dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete cascade,
 version integer not null check(version>0),
 reference_devis text not null unique,
 cree_le timestamptz not null,
 envoi_confirme_le timestamptz,
 primary key(dossier_id,version)
);
create table mecascope_interne.sequences_references_devis(mois date primary key,dernier bigint not null check(dernier>0));
alter table mecascope_interne.references_devis enable row level security;
alter table mecascope_interne.sequences_references_devis enable row level security;
revoke all on mecascope_interne.references_devis,mecascope_interne.sequences_references_devis from public,anon,authenticated;

create function mecascope_interne.formater_reference_devis(p_mois date,p_rang bigint)
returns text language sql immutable set search_path='' as $f$
 select 'MS-D'||to_char(p_mois,'MMYY')||case when p_rang<100 then lpad(p_rang::text,3,'0') else p_rang::text end;
$f$;
with sources as (
 select dossier_id,version,accepte_le t from mecascope_interne.devis_courriels
 union all select id,coalesce(devis_version,1),devis_email_envoye_le from public.meca_demandes_unitaires where devis_email_envoye_le is not null and devis_email_resend_id is not null
 union all select dossier_id,1,envoye_initial_le from public.meca_memos_offres_initiales where source='courriel_original_resend_verifie' and source_email_id is not null
), sent as (
 select dossier_id,version,min(t) t from sources where t is not null and version>0 group by 1,2
), numbered as (
 select *,date_trunc('month',t at time zone 'Europe/Paris')::date mois,
 row_number() over(partition by date_trunc('month',t at time zone 'Europe/Paris') order by t,dossier_id,version) rang from sent
), saved as (
 insert into mecascope_interne.references_devis
 select dossier_id,version,mecascope_interne.formater_reference_devis(mois,rang),t,t from numbered
 returning cree_le
)
insert into mecascope_interne.sequences_references_devis select date_trunc('month',cree_le at time zone 'Europe/Paris')::date,count(*) from saved group by 1;

create function mecascope_interne.allouer_reference_devis(p_dossier uuid,p_version int,p_date timestamptz,p_confirme boolean)
returns text language plpgsql security definer set search_path='' as $f$
declare v_ref text; v_mois date; v_rang bigint;
begin
 if p_version<1 or p_date is null then raise check_violation;end if;
 -- Serialize by dossier (one reference per version) and by month (one number per quote).
 perform 1 from public.meca_demandes_unitaires where id=p_dossier for no key update;
 if not found then return null;end if;
 select reference_devis into v_ref from mecascope_interne.references_devis where dossier_id=p_dossier and version=p_version;
 if v_ref is not null then
  if p_confirme then update mecascope_interne.references_devis set envoi_confirme_le=least(envoi_confirme_le,p_date) where dossier_id=p_dossier and version=p_version;end if;
  return v_ref;
 end if;
 v_mois:=date_trunc('month',p_date at time zone 'Europe/Paris')::date;
 insert into mecascope_interne.sequences_references_devis as seq values(v_mois,1)
  on conflict(mois) do update set dernier=seq.dernier+1 returning dernier into v_rang;
 v_ref:=mecascope_interne.formater_reference_devis(v_mois,v_rang);
 insert into mecascope_interne.references_devis values(p_dossier,p_version,v_ref,p_date,case when p_confirme then p_date end);
 return v_ref;
end $f$;
create function public.meca_service_numero_devis(p_dossier uuid,p_version int,p_mode text)
returns text language plpgsql security definer set search_path='' as $f$
declare v_ref text;
begin
 select reference_devis into v_ref from mecascope_interne.references_devis where dossier_id=p_dossier and version=p_version
  and (envoi_confirme_le is not null or p_mode in ('reserve','retry'));
 if v_ref is not null or p_mode is distinct from 'reserve' then return v_ref; end if;
 if not exists(select 1 from public.meca_demandes_unitaires where id=p_dossier and devis_version=p_version and statut='devis_envoye'
   and devis_envoye_le is not null and supprime_admin_le is null and cloture_admin_le is null) then return null;end if;
 return mecascope_interne.allouer_reference_devis(p_dossier,p_version,clock_timestamp(),false);
end $f$;
revoke all on function public.meca_service_numero_devis(uuid,int,text),mecascope_interne.allouer_reference_devis(uuid,int,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.meca_service_numero_devis(uuid,int,text) to service_role;

create function mecascope_interne.confirmer_reference_devis()
returns trigger language plpgsql security definer set search_path='' as $f$
begin
 if tg_table_name='devis_courriels' then
  perform mecascope_interne.allouer_reference_devis(new.dossier_id,new.version,new.accepte_le,true);
 elsif new.devis_email_envoye_le is not null and new.devis_email_resend_id is not null
  and (old.devis_email_resend_id is distinct from new.devis_email_resend_id or old.devis_email_envoye_le is distinct from new.devis_email_envoye_le) then
  perform mecascope_interne.allouer_reference_devis(new.id,coalesce(new.devis_version,1),new.devis_email_envoye_le,true);
 end if;
 return new;
end $f$;
create trigger meca_numero_devis_courriel after insert on mecascope_interne.devis_courriels
 for each row execute function mecascope_interne.confirmer_reference_devis();
create trigger meca_numero_devis_confirme after update of devis_email_resend_id,devis_email_envoye_le on public.meca_demandes_unitaires
 for each row execute function mecascope_interne.confirmer_reference_devis();

create function mecascope_interne.figer_devis_de_facture()
returns trigger language plpgsql security definer set search_path='' as $f$
declare v_ref text;
begin
 if new.document_data is null or new.inspection_etape is not null then return new;end if;
 select q.reference_devis into v_ref from public.meca_demandes_unitaires d join mecascope_interne.references_devis q
  on q.dossier_id=d.id and q.version=d.devis_version and q.envoi_confirme_le is not null
  where d.id=new.dossier_id and d.devis_decision='accepte'
    and (new.vehicule_etape is not null or coalesce(d.details->>'_meca_intake_kind','part')='part');
 if v_ref is not null then new.document_data:=new.document_data||jsonb_build_object('quote_reference',v_ref); end if;
 return new;
end $f$;
create trigger meca_figer_devis_de_facture before insert on public.meca_factures_directes
 for each row execute function mecascope_interne.figer_devis_de_facture();
CREATE OR REPLACE FUNCTION mecascope_interne.attribuer_reference_facture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mois_emission date; compteur bigint;
begin
 if new.reference_mensuelle is distinct from old.reference_mensuelle then
   raise check_violation using message='La référence de suivi ne peut pas être modifiée.';
 end if;
 if old.numero_stripe is not null then
  if new.numero_stripe is distinct from old.numero_stripe or new.emission_stripe_le is distinct from old.emission_stripe_le then
    raise check_violation using message='Les informations de la facture émise sont immuables.';
  end if;
  return new;
 end if;
 if new.numero_stripe is null or new.emission_stripe_le is null then return new; end if;
 if new.stripe_invoice_id is null then raise check_violation using message='Facture Stripe manquante.'; end if;
 -- Preserve the exact document and the email payload of already-issued historical invoices.
 if old.envoi_tente_le is not null or old.envoye_le is not null or old.pdf_envoi_tente_le is not null then return new; end if;
 mois_emission:=date_trunc('month',new.emission_stripe_le at time zone 'Europe/Paris')::date;
 insert into mecascope_interne.sequences_references_factures as seq(mois,dernier)
 values(mois_emission,1)
 on conflict (mois) do update set dernier=seq.dernier+1 returning dernier into compteur;
 new.reference_mensuelle:='MS-F'||to_char(mois_emission,'MMYY')||
   case when compteur<100 then lpad(compteur::text,3,'0') else compteur::text end;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_messages(p_dossier uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if not exists(select 1 from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null) then raise exception 'Dossier inconnu';end if;
 return jsonb_build_object(
 'dossier',(select jsonb_build_object('id',id,'reference',reference,'contact',contact,'email',email,'statut',statut,'cloture_admin_le',cloture_admin_le) from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null),
 'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'auteur',auteur,'contenu',contenu,'cree_le',cree_le,'canal',canal_dossier,
 'courriel_accepte_le',courriel_accepte_le,'courriel_non_confirme',courriel_non_confirme,'evenements',mecascope_interne.meca_courriel_evenements(courriel_resend_id)) order by cree_le,id),'[]'::jsonb)
 from public.meca_messages_dossiers where dossier_id=p_dossier),
 'devis',(select coalesce(jsonb_agg(jsonb_build_object('sujet',q.sujet,'contenu',q.contenu,'version',q.version,'courriel_accepte_le',q.accepte_le,'evenements',
 mecascope_interne.meca_courriel_evenements(q.resend_id::text))
 order by q.accepte_le desc,q.resend_id),'[]'::jsonb)
 from mecascope_interne.devis_courriels q join public.meca_demandes_unitaires d on d.id=q.dossier_id where q.dossier_id=p_dossier),
 'devis_references',(select coalesce(jsonb_agg(jsonb_build_object('version',version,'reference_devis',reference_devis,'envoye_le',envoi_confirme_le) order by envoi_confirme_le desc,version desc),'[]'::jsonb) from mecascope_interne.references_devis where dossier_id=p_dossier and envoi_confirme_le is not null),
 'resultat',(select to_jsonb(r) from public.meca_resultats_fournisseurs r where dossier_id=p_dossier));
end $function$
;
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
 union all
 select r.id,'PRO-'||left(r.id::text,8),coalesce(g.nom,g.contact,'Professionnel'),u.email,g.telephone,
 jsonb_build_object('brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece,'budget',r.budget),
 r.statut,null::text,r.cree_le,null::text,null::timestamptz,null::timestamptz,null::timestamptz,false,null::timestamptz,null::timestamptz,null::timestamptz,null::timestamptz, 'professionnel',r.garage_id,r.cloture_admin_le,null::timestamptz,'{}'::jsonb
 from public.meca_recherches r left join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id
 ), filtered as (
 select unified.*,invoice_hits.facture_references,quote_hits.reference_devis as devis_recherche from unified left join invoice_hits on invoice_hits.dossier_id=unified.id left join quote_hits on quote_hits.dossier_id=unified.id
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and (cloture_admin_le is null or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null))) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and (p_statut<>'deposee' or questions_envoyees_le is null)) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$
;
