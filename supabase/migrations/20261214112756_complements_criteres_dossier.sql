-- Internal overlays: do not update original customer requests or amounts already offered.
create table mecascope_interne.complements_criteres_dossier (
  scope text not null,
  dossier_id uuid not null,
  unitaire_id uuid references public.meca_demandes_unitaires(id) on delete cascade,
  pro_id uuid references public.meca_recherches(id) on delete cascade,
  passif_id uuid references public.meca_clients_passifs(id) on delete cascade,
  champs jsonb not null default '{}'::jsonb,
  version integer not null check (version > 0),
  modifie_le timestamptz not null default now(),
  primary key (scope,dossier_id),
  check (num_nonnulls(unitaire_id,pro_id,passif_id)=1 and
    (scope='unit' and unitaire_id is not null and dossier_id=unitaire_id or
     scope='pro' and pro_id is not null and dossier_id=pro_id or
     scope='passive' and passif_id is not null and dossier_id=passif_id))
);
create index on mecascope_interne.complements_criteres_dossier(unitaire_id) where unitaire_id is not null;
create index on mecascope_interne.complements_criteres_dossier(pro_id) where pro_id is not null;
create index on mecascope_interne.complements_criteres_dossier(passif_id) where passif_id is not null;
alter table mecascope_interne.complements_criteres_dossier enable row level security;
revoke all on mecascope_interne.complements_criteres_dossier from public, anon, authenticated;

create function public.meca_admin_complements_criteres(p_scope text,p_id uuid,p_data jsonb,p_version integer)
returns jsonb language plpgsql security definer set search_path to ''
as $body$
declare kind text; allowed text[]; stored jsonb; rev integer; changed_at timestamptz;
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
   allowed:=case kind
     when 'vehicle' then string_to_array('vehicleType,brand,model,year,budget,budgetMin,searchZone,location,mileageMax,yearMin,fuel,gearbox,trim,engine,bodyStyle,seats,condition,inspectionRequired,registrationRequired,serviceHistoryRequired,converted,deadline,repatriation,vin,requiredOptions,constraints,tradeoffs,registration,colourType,colourCode,postalCode,radiusKm,notes',',')
     when 'inspection' then string_to_array('vehicle_type,brand,model,trim,engine,year,mileage,vin,listing_url,seller_type,city,postal,country,preferred_date,alternate_date,time_slot,criteria,registration,colourType,colourCode,askingPrice,location,notes',',')
     else string_to_array('part,ref,vehicleType,brand,model,year,engine,engineCode,fuel,trim,gearbox,gearbox_ref,vin,registration,side,dimensions,colourType,colourCode,condition,budget,searchZone,sourceRegion,recoveryMethod,pickupCity,pickupRadiusKm,acceptCompatible,otherReference,requiredOptions,constraints,description_precise,notes,previousSteps',',') end;
   if jsonb_typeof(p_data)<>'object' or p_version is null or p_version<0 or octet_length(p_data::text)>24000
   then raise invalid_parameter_value using message='Compléments invalides'; end if;
   if exists(select 1 from jsonb_each(p_data) x(key,value)
     where not (x.key=any(allowed)) or jsonb_typeof(x.value)<>'string'
       or coalesce(nullif(btrim(x.value#>>'{}'),''),'')=''
       or length(x.value#>>'{}')>case when x.key in ('notes','description_precise','previousSteps','requiredOptions','constraints','tradeoffs','criteria','listing_url') then 2500 else 240 end)
   then raise invalid_parameter_value using message='Champ invalide ou trop long'; end if;

   perform pg_advisory_xact_lock(hashtextextended('meca-criteres:'||p_scope||':'||p_id,0));
 end if;
 select c.champs,c.version,c.modifie_le into stored,rev,changed_at
 from mecascope_interne.complements_criteres_dossier c where c.scope=p_scope and c.dossier_id=p_id;
 stored:=coalesce(stored,'{}'::jsonb);rev:=coalesce(rev,0);
 if p_data is not null then
   if rev<>p_version then
     raise exception using errcode='40001',message='Le dossier a été modifié. Copie tes changements, puis actualise la page.';
   end if;
   if p_data is distinct from stored then
     insert into mecascope_interne.complements_criteres_dossier(scope,dossier_id,unitaire_id,pro_id,passif_id,champs,version)
     values(p_scope,p_id,case when p_scope='unit' then p_id end,case when p_scope='pro' then p_id end,
       case when p_scope='passive' then p_id end,p_data,rev+1)
     on conflict(scope,dossier_id) do update set champs=excluded.champs,version=excluded.version,modifie_le=now()
     returning champs,version,modifie_le into stored,rev,changed_at;
   end if;
 end if;
 return jsonb_build_object('data',stored,'version',rev,'updated_at',changed_at);
end;
$body$;
revoke all on function public.meca_admin_complements_criteres(text,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.meca_admin_complements_criteres(text,uuid,jsonb,integer) to authenticated;
