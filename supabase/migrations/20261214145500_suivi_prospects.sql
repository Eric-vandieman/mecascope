-- A prospect is an internal dossier, not a received research request.
alter table public.meca_demandes_unitaires drop constraint meca_demandes_unitaires_statut_check;
alter table public.meca_demandes_unitaires add constraint meca_demandes_unitaires_statut_check
 check (statut in ('deposee','devis_envoye','acompte_paye','reussite','solde_paye','echec','annulee','refuse','prospect'));

CREATE OR REPLACE FUNCTION public.meca_admin_creer_fiche_demande(p_contact jsonb, p_dossier jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 pre text:=trim(coalesce(p_contact->>'firstName','')); n text:=trim(coalesce(p_contact->>'lastName',''));
 e text:=lower(trim(coalesce(p_contact->>'email',''))); tel text:=trim(coalesce(p_contact->>'phone',''));
 profil text:=coalesce(p_contact->>'clientType',''); organisation text:=nullif(trim(coalesce(p_contact->>'company','')),'');
 siret text:=nullif(p_contact->>'siret',''); c public.meca_contacts_manuels%rowtype;
 new_id uuid; new_ref text; participant uuid; d jsonb;
 prospect bool:=coalesce(p_contact->'prospect'='true'::jsonb,false); rythme date; origine text; note text;
begin
 if auth.uid() is null or not(exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if length(pre) not between 1 and 60 or length(n) not between 1 and 60 or length(e)>254
  or e !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$' or e ~ '@(sessions[.]mecascope[.]fr|invalid[.]local)$'
  or tel !~ '^\+?[0-9]{9,15}$' or profil not in ('particulier','professionnel')
  or length(organisation)>120 or (siret is not null and siret !~ '^[0-9]{14}$')
 then raise exception 'Coordonnées ou profil invalides' using errcode='22023';end if;
 if profil='particulier' then organisation:=null;siret:=null;end if;
 if prospect then
  if coalesce(p_contact->>'followupDate','')<>'' then
   if p_contact->>'followupDate' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Date de relance non valide' using errcode='22023';end if;
   rythme:=(p_contact->>'followupDate')::date;
   if rythme not between date '2000-01-01' and date '2100-12-31' then raise exception 'Date de relance non valide' using errcode='22023';end if;
  end if;
  origine:=coalesce(p_contact->>'prospectSource','');
  if origine not in ('leboncoin','telephone','email','autre') then raise exception 'Origine du prospect non valide' using errcode='22023';end if;
  note:=left(trim(coalesce(p_contact->>'prospectNote','')),500);
  if p_dossier is null then raise exception 'Fiche prospect non valide' using errcode='22023';end if;
 end if;
 if p_dossier is not null then
  new_id:=(p_dossier->>'id')::uuid; new_ref:=p_dossier->>'reference'; d:=p_dossier->'details';
  if new_id is null or new_ref is null or new_ref !~ '^MEC-(PIE|VEH|PROSP)-[A-F0-9]{12}$' or jsonb_typeof(d) is distinct from 'object'
   or length(d::text)>9500 or not coalesce((
    (prospect and d->>'_meca_intake_kind'='prospect' and new_ref like 'MEC-PROSP-%') or
    (coalesce(d->>'_meca_intake_kind','') in ('part','vehicle') and new_ref not like 'MEC-PROSP-%'
     and coalesce(d->>'vehicleType','') in ('automobile','moto','scooter','quad','agricole','collection','utilitaire','autre')
     and coalesce(d->>'searchZone','') in ('france','monde','rayon'))
   ),false)
  then raise exception 'Critères de recherche non valides' using errcode='22023';end if;
  -- Keep only request fields. Never permit a caller to inject payment or consent markers.
  d:=(select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from pg_catalog.jsonb_each(d) f(k,v)
   where k=any(array['_meca_intake_kind','vehicleType','brand','model','brands','models','year','yearMin','part','vin','ref','oem','partReference',
    'gearbox_ref','engine','trim','gearbox','fuel','notes','searchZone','postalCode','radiusKm','budget','budgetMin','mileageMax',
    'inspectionRequired','registrationRequired','serviceHistoryRequired','converted','constraints','requiredOptions','location','deadline',
    'bodyStyle','seats','condition','tradeoffs','repatriation','registration','colourType','colourCode','acceptCompatible']));
  d:=d||jsonb_strip_nulls(jsonb_build_object('sourceDemande','contact_direct_administration','_meca_intake_v1',true,
    'firstName',pre,'lastName',n,'clientType',profil,'company',organisation,'siretContact',siret,
    '_meca_reply_due_at',case when not prospect and d->>'_meca_intake_kind'='part' then now()+interval '24 hours' else null end));
  if prospect then d:=d||jsonb_strip_nulls(jsonb_build_object('_meca_prospect_source',origine,'_meca_prospect_followup_on',rythme,'_meca_prospect_note',nullif(note,'')));end if;
 end if;
 insert into public.meca_contacts_manuels(prenom,nom,email,telephone,profil_client,entreprise,siret_contact,cree_par)
 values(pre,n,e,tel,profil,organisation,siret,auth.uid())
 on conflict(email) do update set prenom=excluded.prenom,nom=excluded.nom,telephone=excluded.telephone,profil_client=excluded.profil_client,
 entreprise=excluded.entreprise,siret_contact=excluded.siret_contact,modifie_le=now()
 returning * into c;
 if new_id is not null then
  if profil='particulier' and not prospect then select id into participant from auth.users
   where lower(email)=e and raw_user_meta_data->>'profil'='particulier' and email_confirmed_at is not null limit 1;end if;
  insert into public.meca_demandes_unitaires(id,reference,contact,email,telephone,particulier_id,details,statut,mode_paiement,urgent)
   values(new_id,new_ref,pre||' '||n,e,tel,participant,d,case when prospect then 'prospect' else 'deposee' end,'acompte_solde',false)
   on conflict(id) do nothing;
  if not exists(select 1 from public.meca_demandes_unitaires where id=new_id and email=e and supprime_admin_le is null)
   then raise exception 'Le dossier a changé' using errcode='22023';end if;
 end if;
 return jsonb_strip_nulls(jsonb_build_object('ok',true,'email',c.email,'contactId',c.id,'id',new_id,'reference',new_ref));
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
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and statut<>'prospect' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and statut<>'prospect' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and (p_statut<>'deposee' or questions_envoyees_le is null)) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by (statut='prospect') desc,case when statut='prospect' then nullif(details->>'_meca_prospect_followup_on','') end asc nulls last,cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by (p.statut='prospect') desc,case when p.statut='prospect' then nullif(p.details->>'_meca_prospect_followup_on','') end asc nulls last,p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_stats_demandes_types(p_jours integer DEFAULT 30)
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
   where d.statut<>'prospect' and d.details->>'_meca_intake_kind' is distinct from 'inspection' and d.cree_le >= (jour_debut::timestamp at time zone 'Europe/Paris')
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
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_fichier_clients()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not (
   exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
   or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise exception 'Administration réservée' using errcode='42501'; end if;
 return jsonb_build_object(
 'dossiers',coalesce((select jsonb_agg(jsonb_build_object(
   'id',id,'reference',reference,'contact',contact,'email',email,'telephone',telephone,
   'garage_id',garage_id,'cree_le',cree_le,'statut',statut,'offre',offre,
   'details',jsonb_build_object('brand',details->>'brand','model',details->>'model','part',details->>'part','year',details->>'year','vehicleType',details->>'vehicleType','_meca_intake_kind',details->>'_meca_intake_kind','_meca_prospect_source',details->>'_meca_prospect_source','_meca_prospect_followup_on',details->>'_meca_prospect_followup_on'),
   'initial_paid_at',initial_paid_at,'solde_paid_at',solde_paid_at,
   'express_option',express_option,'reservation_option',reservation_option,'devis_version',devis_version,'devis_total_personnalise_centimes',devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',devis_acompte_personnalise_centimes,
   'reservation_validee',reservation_validee,'express_validee',express_validee,
   'options_paiement_avance',options_paiement_avance,'devis_decision',devis_decision,'devis_email_envoye_le',devis_email_envoye_le,'devis_email_delivre_confirme',devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',devis_email_ouverture_detectee_le,'devis_page_consultee_le',devis_page_consultee_le,'revision_demandee_le',revision_demandee_le,'revision_demande_details',revision_demande_details,'cloture_admin_le',cloture_admin_le,'cloture_admin_motif',cloture_admin_motif
 ) order by cree_le desc) from public.meca_demandes_unitaires d where d.supprime_admin_le is null and not exists(select 1 from public.meca_admin_fiches_masquees m where (m.type_client='professionnel' and d.garage_id::text=m.cle) or (m.type_client='particulier' and d.garage_id is null and (m.cle=lower(d.email) or m.cle='sha256:'||encode(extensions.digest(lower(d.email),'sha256'),'hex'))))),'[]'::jsonb),
 'garages',coalesce((select jsonb_agg(jsonb_build_object(
   'id',g.id,'nom',g.nom,'contact',g.contact,'telephone',g.telephone,
   'email',u.email,'cree_le',g.cree_le,'ville',g.ville,'siret',g.siret
 ) order by g.cree_le desc) from public.meca_garages g left join auth.users u on u.id=g.owner_id where not exists(select 1 from public.meca_admin_fiches_masquees m where m.type_client='professionnel' and m.cle=g.id::text)),'[]'::jsonb),
 'recherches_pro',coalesce((select jsonb_agg(jsonb_build_object(
   'id',id,'garage_id',garage_id,'cree_le',cree_le,'statut',statut,
   'marque',marque,'modele',modele,'piece',piece,'reference_piece',reference_piece,'cloture_admin_le',cloture_admin_le,'cloture_admin_motif',cloture_admin_motif
 ) order by cree_le desc) from public.meca_recherches r where not exists(select 1 from public.meca_admin_fiches_masquees m where m.type_client='professionnel' and m.cle=r.garage_id::text)),'[]'::jsonb),
 'comptes_particuliers',coalesce((select jsonb_agg(jsonb_build_object(
   'id',id,'email',email,
   'telephone',coalesce(nullif(raw_user_meta_data->>'telephone',''),nullif(phone,'')),
   'prenom',coalesce(raw_user_meta_data->>'prenom',''),
   'nom',coalesce(raw_user_meta_data->>'nom',raw_user_meta_data->>'name',raw_user_meta_data->>'full_name',''),
   'nom_complet',trim(concat_ws(' ',nullif(raw_user_meta_data->>'prenom',''),nullif(raw_user_meta_data->>'nom',''))),
   'email_confirme_le',email_confirmed_at,
   'derniere_connexion_le',last_sign_in_at,
   'cree_le',created_at
 ) order by created_at desc) from auth.users u where raw_user_meta_data->>'profil'='particulier' and email is not null and not exists(select 1 from public.meca_admin_fiches_masquees m where m.type_client='particulier' and (m.cle=lower(u.email) or m.cle='sha256:'||encode(extensions.digest(lower(u.email),'sha256'),'hex')))),'[]'::jsonb)
 );
end $function$
;

create function public.meca_admin_suivi_prospect(p_dossier uuid,p_operation text,p_relance date default null)
returns jsonb language plpgsql security definer set search_path='' as $func$
declare d public.meca_demandes_unitaires%rowtype;
begin
 if auth.uid() is null or not(exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 select * into d from public.meca_demandes_unitaires where id=p_dossier and statut='prospect' and supprime_admin_le is null and cloture_admin_le is null for update;
 if not found then return jsonb_build_object('ok',false,'message','Ce prospect n’est plus actif.');end if;
 if p_operation='date' then
  if p_relance is not null and p_relance not between date '2000-01-01' and date '2100-12-31' then
   return jsonb_build_object('ok',false,'message','Date de relance invalide.');
  end if;
  update public.meca_demandes_unitaires set details=case when p_relance is null then details-'_meca_prospect_followup_on'
   else details||jsonb_build_object('_meca_prospect_followup_on',p_relance) end,modifie_le=now() where id=d.id;
  return jsonb_build_object('ok',true,'message','Date de relance enregistrée.');
 elsif p_operation='cloturer' then
  update public.meca_demandes_unitaires set cloture_admin_le=now(),cloture_admin_motif='Suivi prospect clôturé',modifie_le=now() where id=d.id;
  return jsonb_build_object('ok',true,'message','Suivi prospect clôturé.');
 elsif p_operation='convertir' then
  if d.details->>'_meca_intake_kind' not in ('part','vehicle') or d.details->>'_meca_intake_kind' is null then
   return jsonb_build_object('ok',false,'message','Ajoutez les critères de recherche depuis la fiche client avant de passer à une demande.');
  end if;
  update public.meca_demandes_unitaires set statut='deposee',modifie_le=now(),details=(details-'_meca_prospect_followup_on')||
   jsonb_strip_nulls(jsonb_build_object('_meca_prospect_converti_le',now(),'_meca_reply_due_at',case when d.details->>'_meca_intake_kind'='part' then now()+interval '24 hours' end))
   where id=d.id;
  return jsonb_build_object('ok',true,'message','Prospect converti en demande. Aucun message ni paiement déclenché.');
 end if;
 return jsonb_build_object('ok',false,'message','Action non autorisée.');
end $func$;
revoke all on function public.meca_admin_suivi_prospect(uuid,text,date) from public,anon,authenticated;
grant execute on function public.meca_admin_suivi_prospect(uuid,text,date) to authenticated;

CREATE OR REPLACE FUNCTION public.meca_push_on_unitaire()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if TG_OP='INSERT' then
   if NEW.statut='prospect' then return NEW; end if;
   if NEW.details->>'_meca_intake_kind'='vehicle' then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande_vehicule','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche de véhicule enregistrée');
   elsif NEW.details->>'_meca_intake_kind'='inspection' then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande','unitaire',NEW.id,NEW.reference,'Nouvelle demande d’inspection de pré-achat enregistrée');
   elsif NEW.urgent then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'demande_urgente','unitaire',NEW.id,NEW.reference,'🚨 DEMANDE URGENTE — à examiner en priorité (Express non souscrit)');
   else
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche enregistrée');
   end if;
   return NEW;
 end if;
 if NEW.statut='reussite' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:reussite:'||NEW.id,'piece_trouvee','unitaire',NEW.id,NEW.reference,'Une source compatible a été trouvée ; résultat à consulter');
 end if;
 if NEW.statut='echec' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:echec:'||NEW.id,'recherche_infructueuse','unitaire',NEW.id,NEW.reference,'La recherche est clôturée sans résultat');
 end if;
 if NEW.initial_paid_at is not null and OLD.initial_paid_at is null then
   perform public.meca_push_enqueue('paiement:initial:'||NEW.id,'paiement_initial','unitaire',NEW.id,NEW.reference,'Paiement confirmé : recherche à démarrer');
 end if;
 if NEW.solde_paid_at is not null and OLD.solde_paid_at is null then
   perform public.meca_push_enqueue('paiement:solde:'||NEW.id,'solde_regle','unitaire',NEW.id,NEW.reference,'Paiement du solde confirmé');
 end if;
 if NEW.statut='devis_envoye' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('proposition:'||NEW.id,'devis_emis','unitaire',NEW.id,NEW.reference,'Proposition envoyée, en attente de réponse');
 end if;
 if NEW.devis_decision='accepte' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:accepte:'||NEW.id,'devis_accepte','unitaire',NEW.id,NEW.reference,'Le client a accepté son devis ; paiement initial attendu');
 end if;
 if NEW.devis_decision='refuse' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:refuse:'||NEW.id,'devis_refuse','unitaire',NEW.id,NEW.reference,'Le client a refusé son devis ; dossier clôturé');
 end if;
 if NEW.express_option is not null and OLD.express_option is distinct from NEW.express_option then
   perform public.meca_push_enqueue('urgent:'||NEW.id||':'||NEW.express_option,'dossier_urgent','unitaire',NEW.id,NEW.reference,'Une demande comporte une option Express');
 end if;
 return NEW;
end $function$;
