create or replace function public.meca_admin_preferences_dossier(p_scope text,p_id uuid,p_data jsonb,p_version integer)
returns jsonb language plpgsql security definer set search_path to ''
as $body$
declare kind text; stored jsonb; rev integer; changed_at timestamptz;
begin
 if auth.uid() is null or not (
    exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
    or exists(select 1 from public.meca_admins where user_id=auth.uid()))
 then raise insufficient_privilege using message='Administration réservée'; end if;

 case p_scope
 when 'unit' then
   select case d.details->>'_meca_intake_kind' when 'vehicle' then 'vehicle' when 'inspection' then 'inspection' else 'part' end
   into kind from public.meca_demandes_unitaires d where d.id=p_id and d.supprime_admin_le is null;
 when 'pro' then
   select 'part' into kind from public.meca_recherches where id=p_id;
 when 'passive' then
   select 'part' into kind from public.meca_clients_passifs where id=p_id;
 else raise invalid_parameter_value using message='Type de dossier invalide';
 end case;
 if kind is null then raise no_data_found using message='Dossier introuvable'; end if;

 if p_data is not null then
   if jsonb_typeof(p_data)<>'object' or p_version is null or p_version<0 or octet_length(p_data::text)>1200
   then raise invalid_parameter_value using message='Compléments invalides'; end if;
   if exists(select 1 from jsonb_each(p_data) x(key,value)
     where x.key not in ('street','city','postal','budget','delivery','webZone','manualZone') or jsonb_typeof(x.value)<>'string'
       or (x.key<>'street' and coalesce(nullif(btrim(x.value#>>'{}'),''),'')='')
       or length(x.value#>>'{}')>case when x.key='street' then 180 when x.key='city' then 120 when x.key='postal' then 16 else 32 end
       or (x.key='budget' and (x.value#>>'{}') !~ '^[0-9]{1,8}([.][0-9]{1,2})?$')
       or (x.key='delivery' and (x.value#>>'{}') not in ('oui','non','indifferent'))
       or (x.key in ('webZone','manualZone') and (x.value#>>'{}') not in ('france','international')))
   then raise invalid_parameter_value using message='Champ invalide ou trop long'; end if;

   perform pg_advisory_xact_lock(hashtextextended('meca-contact:'||p_scope||':'||p_id,0));
 end if;
 select c.champs,c.version,c.modifie_le into stored,rev,changed_at
 from mecascope_interne.preferences_contact_dossier c where c.scope=p_scope and c.dossier_id=p_id;
 stored:=coalesce(stored,'{}'::jsonb);rev:=coalesce(rev,0);
 if p_data is not null then
   if rev<>p_version then
     raise exception using errcode='40001',message='Le dossier a été modifié. Copie tes changements, puis actualise la page.';
   end if;
   -- Older open tabs submit the full preferences object without this field.
   -- Preserve it unless the new editor explicitly sends an empty street.
   if not (p_data ? 'street') and stored ? 'street' then
     p_data:=p_data||jsonb_build_object('street',stored->>'street');
   elsif p_data ? 'street' then
     if btrim(p_data->>'street')='' then p_data:=p_data-'street';
     else p_data:=jsonb_set(p_data,'{street}',to_jsonb(btrim(p_data->>'street'))); end if;
   end if;
   if p_data is distinct from stored then
     insert into mecascope_interne.preferences_contact_dossier(scope,dossier_id,unitaire_id,pro_id,passif_id,champs,version)
     values(p_scope,p_id,case when p_scope='unit' then p_id end,case when p_scope='pro' then p_id end,
       case when p_scope='passive' then p_id end,p_data,rev+1)
     on conflict(scope,dossier_id) do update set champs=excluded.champs,version=excluded.version,modifie_le=now()
     returning champs,version,modifie_le into stored,rev,changed_at;
   end if;
 end if;
 return jsonb_build_object('data',stored,'version',rev,'updated_at',changed_at);
end;
$body$;
revoke all on function public.meca_admin_preferences_dossier(text,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.meca_admin_preferences_dossier(text,uuid,jsonb,integer) to authenticated;
