-- A missing address stays SQL NULL and is never replaced with a routable dummy address.
alter table public.meca_demandes_unitaires alter column email drop not null;
alter table public.meca_demandes_unitaires add constraint meca_email_obligatoire_hors_prospect check (statut='prospect' or email is not null);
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
 if length(pre)>60 or length(n)>60 or (not prospect and (pre='' or n='' or e='' or tel='' or profil=''))
  or length(e)>254 or (e<>'' and (e !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$' or e ~ '@(sessions[.]mecascope[.]fr|invalid[.]local)$'))
  or (tel<>'' and tel !~ '^\+?[0-9]{9,15}$') or (profil<>'' and profil not in ('particulier','professionnel'))
  or length(organisation)>120 or (siret is not null and siret !~ '^[0-9]{14}$')
 then raise exception 'Coordonnées ou profil invalides' using errcode='22023';end if;
 if profil<>'professionnel' then organisation:=null;siret:=null;end if;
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
    'firstName',nullif(pre,''),'lastName',nullif(n,''),'clientType',nullif(profil,''),'company',organisation,'siretContact',siret,
    '_meca_reply_due_at',case when not prospect and d->>'_meca_intake_kind'='part' then now()+interval '24 hours' else null end));
  if prospect then d:=d||jsonb_strip_nulls(jsonb_build_object('_meca_prospect_source',origine,'_meca_prospect_followup_on',rythme,'_meca_prospect_note',nullif(note,'')));end if;
 end if;
 if not prospect or (pre<>'' and n<>'' and e<>'' and tel<>'' and profil<>'') then
 insert into public.meca_contacts_manuels(prenom,nom,email,telephone,profil_client,entreprise,siret_contact,cree_par)
 values(pre,n,e,tel,profil,organisation,siret,auth.uid())
 on conflict(email) do update set prenom=excluded.prenom,nom=excluded.nom,telephone=excluded.telephone,profil_client=excluded.profil_client,
 entreprise=excluded.entreprise,siret_contact=excluded.siret_contact,modifie_le=now()
 returning * into c;
 end if;
 if new_id is not null then
  if profil='particulier' and not prospect then select id into participant from auth.users
   where lower(email)=e and raw_user_meta_data->>'profil'='particulier' and email_confirmed_at is not null limit 1;end if;
  insert into public.meca_demandes_unitaires(id,reference,contact,email,telephone,particulier_id,details,statut,mode_paiement,urgent)
   values(new_id,new_ref,coalesce(nullif(trim(pre||' '||n),''),e,nullif(tel,''),'Prospect sans nom'),nullif(e,''),nullif(tel,''),participant,d,case when prospect then 'prospect' else 'deposee' end,'acompte_solde',false)
   on conflict(id) do nothing;
  if not exists(select 1 from public.meca_demandes_unitaires where id=new_id and email is not distinct from nullif(e,'') and supprime_admin_le is null)
   then raise exception 'Le dossier a changé' using errcode='22023';end if;
 end if;
 return jsonb_strip_nulls(jsonb_build_object('ok',true,'email',c.email,'contactId',c.id,'id',new_id,'reference',new_ref));
end $function$
;
CREATE OR REPLACE FUNCTION public.meca_admin_suivi_prospect(p_dossier uuid, p_operation text, p_relance date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if nullif(trim(d.email),'') is null or nullif(trim(d.telephone),'') is null or nullif(trim(d.details->>'firstName'),'') is null or nullif(trim(d.details->>'lastName'),'') is null or not coalesce(d.details->>'clientType' in ('particulier','professionnel'),false) then
   return jsonb_build_object('ok',false,'message','Les coordonnées sont incomplètes. Ouvrez la fiche client pour créer une demande avec les coordonnées complètes.');
  end if;
  if d.details->>'_meca_intake_kind' not in ('part','vehicle') or d.details->>'_meca_intake_kind' is null then
   return jsonb_build_object('ok',false,'message','Ajoutez les critères de recherche depuis la fiche client avant de passer à une demande.');
  end if;
  update public.meca_demandes_unitaires set statut='deposee',modifie_le=now(),details=(details-'_meca_prospect_followup_on')||
   jsonb_strip_nulls(jsonb_build_object('_meca_prospect_converti_le',now(),'_meca_reply_due_at',case when d.details->>'_meca_intake_kind'='part' then now()+interval '24 hours' end))
   where id=d.id;
  return jsonb_build_object('ok',true,'message','Prospect converti en demande. Aucun message ni paiement déclenché.');
 end if;
 return jsonb_build_object('ok',false,'message','Action non autorisée.');
end $function$
;
