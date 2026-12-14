create function public.meca_admin_convertir_prospect(p_dossier uuid,p_contact jsonb,p_criteres jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare
 d public.meca_demandes_unitaires%rowtype;
 pre text:=trim(coalesce(p_contact->>'firstName','')); n text:=trim(coalesce(p_contact->>'lastName',''));
 e text:=lower(trim(coalesce(p_contact->>'email',''))); tel text:=trim(coalesce(p_contact->>'phone',''));
 profil text:=coalesce(p_contact->>'clientType',''); organisation text:=nullif(trim(coalesce(p_contact->>'company','')),'');
 siret text:=nullif(p_contact->>'siret',''); details_norm jsonb; k text; participant uuid;
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 select * into d from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null and cloture_admin_le is null for update;
 if not found or d.statut<>'prospect' then return jsonb_build_object('ok',false,'message','Ce dossier n’est plus un prospect actif.');end if;
 if length(pre) not between 1 and 60 or length(n) not between 1 and 60 or length(e)>254
  or e !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$' or e ~ '@(sessions[.]mecascope[.]fr|invalid[.]local)$'
  or tel !~ '^\+?[0-9]{9,15}$' or profil not in ('particulier','professionnel') or length(organisation)>120
  or (siret is not null and siret !~ '^[0-9]{14}$') then
  return jsonb_build_object('ok',false,'message','Complétez les coordonnées nécessaires à une demande.');end if;
 if profil='particulier' then organisation:=null;siret:=null;end if;
 details_norm:=d.details;
 k:=details_norm->>'_meca_intake_kind';
 if k is null or k not in ('part','vehicle') then
  if jsonb_typeof(p_criteres) is distinct from 'object' or length(p_criteres::text)>9500
   or coalesce(p_criteres->>'_meca_intake_kind','') not in ('part','vehicle')
   or coalesce(p_criteres->>'vehicleType','') not in ('automobile','moto','scooter','quad','agricole','collection','utilitaire','autre')
   or coalesce(p_criteres->>'searchZone','') not in ('france','monde','rayon')
   or (p_criteres->>'_meca_intake_kind'='part' and length(trim(coalesce(p_criteres->>'part','')))<2) then
    return jsonb_build_object('ok',false,'message','Renseignez le type et les critères de recherche.');end if;
  details_norm:=details_norm||(select coalesce(jsonb_object_agg(f.k,f.v),'{}'::jsonb) from pg_catalog.jsonb_each(p_criteres) f(k,v)
   where f.k=any(array['_meca_intake_kind','vehicleType','brand','model','brands','models','year','yearMin','part','vin','ref','oem','partReference',
    'gearbox_ref','engine','trim','gearbox','fuel','notes','searchZone','postalCode','radiusKm','budget','budgetMin','mileageMax',
    'inspectionRequired','registrationRequired','serviceHistoryRequired','converted','constraints','requiredOptions','location','deadline',
    'bodyStyle','seats','condition','tradeoffs','repatriation','registration','colourType','colourCode','acceptCompatible']));
  k:=details_norm->>'_meca_intake_kind';
 end if;
 if profil='particulier' then select id into participant from auth.users where lower(email)=e and raw_user_meta_data->>'profil'='particulier' and email_confirmed_at is not null limit 1;end if;
 insert into public.meca_contacts_manuels(prenom,nom,email,telephone,profil_client,entreprise,siret_contact,cree_par)
 values(pre,n,e,tel,profil,organisation,siret,auth.uid())
 on conflict(email) do update set prenom=excluded.prenom,nom=excluded.nom,telephone=excluded.telephone,profil_client=excluded.profil_client,
 entreprise=excluded.entreprise,siret_contact=excluded.siret_contact,modifie_le=now();
 update public.meca_demandes_unitaires set statut='deposee',contact=pre||' '||n,email=e,telephone=tel,particulier_id=participant,modifie_le=now(),
 details=(details_norm-'_meca_prospect_followup_on'-'company'-'siretContact')||jsonb_strip_nulls(jsonb_build_object(
 'firstName',pre,'lastName',n,'clientType',profil,'company',organisation,'siretContact',siret,'_meca_prospect_converti_le',now(),
 '_meca_reply_due_at',case when k='part' then now()+interval '24 hours' end))
 where id=d.id;
 return jsonb_build_object('ok',true,'id',d.id,'reference',d.reference,'message','Prospect converti dans le même dossier.');
end $f$;
revoke all on function public.meca_admin_convertir_prospect(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.meca_admin_convertir_prospect(uuid,jsonb,jsonb) to authenticated;
