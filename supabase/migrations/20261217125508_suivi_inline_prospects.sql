-- Internal prospect tracking only. Keep the existing lifecycle and conversion RPC unchanged.
create function public.meca_admin_etat_prospect(
 p_dossier uuid, p_etat text, p_info_le date, p_relance date, p_revision timestamptz
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
 d public.meca_demandes_unitaires%rowtype;
 suivi jsonb;
 jour date := (now() at time zone 'Europe/Paris')::date;
begin
 if auth.uid() is null or not (
    exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
    or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then
   raise insufficient_privilege using message='Administration réservée';
 end if;
 if (p_etat is not null and p_etat not in ('vente','recherche','reflexion','rappel','sans_reponse','criteres','budget','piste','pause','pret','autre'))
    or (p_info_le is not null and p_info_le not between date '2000-01-01' and jour)
    or (p_relance is not null and p_relance not between date '2000-01-01' and date '2100-12-31') then
   return jsonb_build_object('ok',false,'message','Situation ou dates de suivi invalides.');
 end if;
 select * into d from public.meca_demandes_unitaires
  where id=p_dossier and statut='prospect' and supprime_admin_le is null and cloture_admin_le is null
  for update;
 if not found then
   return jsonb_build_object('ok',false,'message','Ce prospect n’est plus actif. Actualisez la liste.');
 end if;
 if p_revision is distinct from (d.details->>'_meca_prospect_revision')::timestamptz then
   return jsonb_build_object('ok',false,'message','Ce suivi a été modifié ailleurs. Actualisez la liste avant de réessayer.');
 end if;
 suivi:=jsonb_build_object(
   '_meca_prospect_stage',p_etat,'_meca_prospect_observed_on',p_info_le,
   '_meca_prospect_followup_on',p_relance,'_meca_prospect_revision',clock_timestamp()
 );
 update public.meca_demandes_unitaires
  set details=(coalesce(details,'{}'::jsonb)-array['_meca_prospect_stage','_meca_prospect_observed_on','_meca_prospect_followup_on','_meca_prospect_revision'])
      ||jsonb_strip_nulls(suivi)
  where id=d.id;
 return jsonb_build_object('ok',true,'suivi',suivi);
end;
$$;
revoke all on function public.meca_admin_etat_prospect(uuid,text,date,date,timestamptz) from public, anon, authenticated;
grant execute on function public.meca_admin_etat_prospect(uuid,text,date,date,timestamptz) to authenticated;
