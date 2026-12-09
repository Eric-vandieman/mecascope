alter table public.meca_contacts_manuels
 add column if not exists profil_client text not null default 'particulier' check(profil_client in ('particulier','professionnel')),
 add column if not exists entreprise text,
 add column if not exists siret_contact text check(siret_contact is null or siret_contact ~ '^[0-9]{14}$');

create or replace function public.meca_admin_lister_contacts_manuels()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not(exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'prenom',c.prenom,'nom',c.nom,'email',c.email,'telephone',c.telephone,'cree_le',c.cree_le,
 'profil_client',c.profil_client,'entreprise',c.entreprise,'siret_contact',c.siret_contact) order by c.cree_le desc)
 from public.meca_contacts_manuels c
 where not exists(select 1 from public.meca_admin_fiches_masquees m where m.type_client='particulier' and
 (m.cle=lower(c.email) or m.cle='sha256:'||encode(extensions.digest(lower(c.email),'sha256'),'hex')))),'[]'::jsonb);
end $$;

create function public.meca_admin_creer_fiche_demande(p_contact jsonb,p_dossier jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 pre text:=trim(coalesce(p_contact->>'firstName','')); n text:=trim(coalesce(p_contact->>'lastName',''));
 e text:=lower(trim(coalesce(p_contact->>'email',''))); tel text:=trim(coalesce(p_contact->>'phone',''));
 profil text:=coalesce(p_contact->>'clientType',''); organisation text:=nullif(trim(coalesce(p_contact->>'company','')),'');
 siret text:=nullif(p_contact->>'siret',''); c public.meca_contacts_manuels%rowtype;
 new_id uuid; new_ref text; participant uuid; d jsonb;
begin
 if auth.uid() is null or not(exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if length(pre) not between 1 and 60 or length(n) not between 1 and 60 or length(e)>254
  or e !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$' or e ~ '@(sessions[.]mecascope[.]fr|invalid[.]local)$'
  or tel !~ '^\+?[0-9]{9,15}$' or profil not in ('particulier','professionnel')
  or length(organisation)>120 or (siret is not null and siret !~ '^[0-9]{14}$')
 then raise exception 'Coordonnées ou profil invalides' using errcode='22023';end if;
 if profil='particulier' then organisation:=null;siret:=null;end if;
 if p_dossier is not null then
  new_id:=(p_dossier->>'id')::uuid; new_ref:=p_dossier->>'reference'; d:=p_dossier->'details';
  if new_id is null or new_ref is null or new_ref !~ '^MEC-(PIE|VEH)-[A-F0-9]{12}$' or jsonb_typeof(d) is distinct from 'object'
   or length(d::text)>9500 or coalesce(d->>'_meca_intake_kind','') not in ('part','vehicle')
   or coalesce(d->>'vehicleType','') not in ('automobile','moto','scooter','quad','agricole','collection','utilitaire','autre')
   or coalesce(d->>'searchZone','') not in ('france','monde','rayon')
  then raise exception 'Critères de recherche non valides' using errcode='22023';end if;
  -- Keep only request fields. Never permit a caller to inject payment or consent markers.
  d:=(select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from pg_catalog.jsonb_each(d) f(k,v)
   where k=any(array['_meca_intake_kind','vehicleType','brand','model','brands','models','year','yearMin','part','vin','ref','oem','partReference',
    'gearbox_ref','engine','trim','gearbox','fuel','notes','searchZone','postalCode','radiusKm','budget','budgetMin','mileageMax',
    'inspectionRequired','registrationRequired','serviceHistoryRequired','converted','constraints','requiredOptions','location','deadline',
    'bodyStyle','seats','condition','tradeoffs','repatriation','registration','colourType','colourCode','acceptCompatible']));
  d:=d||jsonb_strip_nulls(jsonb_build_object('sourceDemande','contact_direct_administration','_meca_intake_v1',true,
    'firstName',pre,'lastName',n,'clientType',profil,'company',organisation,'siretContact',siret,
    '_meca_reply_due_at',case when d->>'_meca_intake_kind'='part' then now()+interval '24 hours' else null end));
 end if;
 insert into public.meca_contacts_manuels(prenom,nom,email,telephone,profil_client,entreprise,siret_contact,cree_par)
 values(pre,n,e,tel,profil,organisation,siret,auth.uid())
 on conflict(email) do update set prenom=excluded.prenom,nom=excluded.nom,telephone=excluded.telephone,profil_client=excluded.profil_client,
 entreprise=excluded.entreprise,siret_contact=excluded.siret_contact,modifie_le=now()
 returning * into c;
 if new_id is not null then
  if profil='particulier' then select id into participant from auth.users
   where lower(email)=e and raw_user_meta_data->>'profil'='particulier' and email_confirmed_at is not null limit 1;end if;
  insert into public.meca_demandes_unitaires(id,reference,contact,email,telephone,particulier_id,details,statut,mode_paiement,urgent)
   values(new_id,new_ref,pre||' '||n,e,tel,participant,d,'deposee','acompte_solde',false)
   on conflict(id) do nothing;
  if not exists(select 1 from public.meca_demandes_unitaires where id=new_id and email=e and supprime_admin_le is null)
   then raise exception 'Le dossier a changé' using errcode='22023';end if;
 end if;
 return jsonb_strip_nulls(jsonb_build_object('ok',true,'email',c.email,'contactId',c.id,'id',new_id,'reference',new_ref));
end $$;
revoke all on function public.meca_admin_creer_fiche_demande(jsonb,jsonb) from public,anon;
grant execute on function public.meca_admin_creer_fiche_demande(jsonb,jsonb) to authenticated;
