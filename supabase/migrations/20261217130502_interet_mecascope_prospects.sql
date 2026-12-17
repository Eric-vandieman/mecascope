-- Keep the five-argument RPC working for tabs opened before the change.
create function public.meca_admin_etat_prospect(
 p_dossier uuid, p_etat text, p_info_le date, p_relance date, p_revision timestamptz, p_interet integer
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
 resultat jsonb;
 note jsonb;
begin
 if auth.uid() is null or not (
    exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
    or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then
   raise insufficient_privilege using message='Administration réservée';
 end if;
 if p_interet is not null and p_interet not between 1 and 5 then
   return jsonb_build_object('ok',false,'message','Choisissez une note entre 1 et 5, ou Automatique.');
 end if;
 -- Existing RPC checks the active prospect and revision and locks the same row.
 resultat:=public.meca_admin_etat_prospect(p_dossier,p_etat,p_info_le,p_relance,p_revision);
 if resultat->>'ok' is distinct from 'true' then return resultat; end if;
 note:=jsonb_build_object('_meca_prospect_interest',p_interet);
 update public.meca_demandes_unitaires
  set details=(details-'_meca_prospect_interest')||jsonb_strip_nulls(note)
  where id=p_dossier;
 return jsonb_set(resultat,'{suivi}',(resultat->'suivi')||note);
end;
$$;
revoke all on function public.meca_admin_etat_prospect(uuid,text,date,date,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.meca_admin_etat_prospect(uuid,text,date,date,timestamptz,integer) to authenticated;
