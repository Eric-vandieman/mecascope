-- Correcting an unpaid, unaccepted quote's address revokes that version without sending anything.
create table if not exists mecascope_interne.devis_destinataires_rectifies(
 dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete cascade,
 version integer not null,
 ancien_email text,
 envoye_le timestamptz,
 delivre_le timestamptz,
 resend_id text,
 rectifie_le timestamptz not null default now(),
 primary key(dossier_id,version)
);
alter table mecascope_interne.devis_destinataires_rectifies enable row level security;
revoke all on mecascope_interne.devis_destinataires_rectifies from public,anon,authenticated;

create or replace function public.meca_admin_preferences_dossier(p_scope text,p_id uuid,p_data jsonb,p_version integer)
returns jsonb language plpgsql security definer set search_path to ''
as $body$
declare kind text; stored jsonb; rev integer; changed_at timestamptz;
 rec public.meca_demandes_unitaires%rowtype;
 edit_identity jsonb; identity jsonb; next_details jsonb;
 pre text; nom text; next_contact text; next_email text; next_phone text; salut text;
 old_pre text; old_nom text;
 email_locked boolean:=false; identity_changed boolean:=false;
 quote_pending boolean:=false; quote_reset boolean:=false;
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

 if p_scope='unit' then
   if p_data is not null then
     select * into rec from public.meca_demandes_unitaires where id=p_id and supprime_admin_le is null for update;
   else
     select * into rec from public.meca_demandes_unitaires where id=p_id and supprime_admin_le is null;
   end if;
   if rec.id is null then raise no_data_found using message='Dossier introuvable';end if;
   quote_pending:=rec.statut='devis_envoye' and rec.devis_decision='en_attente'
     and rec.mode_paiement='paiement_direct' and rec.details->>'_meca_ordre_mission'='true'
     and rec.cloture_admin_le is null;
   email_locked:=rec.particulier_id is not null or rec.garage_id is not null
     or rec.initial_session is not null or rec.solde_session is not null
     or rec.initial_paid_at is not null or rec.solde_paid_at is not null or rec.empreinte_payment_intent is not null
     or rec.devis_decision='accepte'
     or ((rec.devis_email_envoye_le is not null or rec.statut='devis_envoye') and not coalesce(quote_pending,false))
     or exists(select 1 from public.meca_factures_directes f where f.dossier_id=rec.id and f.statut in ('preparation','open','paid','uncollectible'))
     or exists(select 1 from public.meca_clients_passifs p where p.dossier_id=rec.id);
   old_pre:=coalesce(rec.details->>'firstName',rec.details->>'first_name',rec.details->'coordonnees'->>'prenom','');
   old_nom:=coalesce(rec.details->>'lastName',rec.details->>'last_name',rec.details->'coordonnees'->>'nom','');
   if old_pre='' and old_nom='' and coalesce(rec.contact,'')<>coalesce(rec.email,'') and strpos(coalesce(rec.contact,''),'@')=0 then
    old_pre:=case when strpos(btrim(rec.contact),' ')>0 then split_part(btrim(rec.contact),' ',1) else '' end;
    old_nom:=btrim(substr(btrim(rec.contact),length(old_pre)+1));
   end if;
 end if;


 if p_data is not null then
   if jsonb_typeof(p_data)<>'object' or p_version is null or p_version<0 or octet_length(p_data::text)>2800
   then raise invalid_parameter_value using message='Compléments invalides'; end if;
   if p_data ? '_identity' then
    edit_identity:=p_data->'_identity';
    p_data:=p_data-'_identity';
    if p_scope<>'unit' or jsonb_typeof(edit_identity)<>'object' or exists(
      select 1 from jsonb_each(edit_identity) f
      where f.key not in ('firstName','lastName','email','phone','clientType','company','siret','civilite') or jsonb_typeof(f.value)<>'string'
        or (f.value#>>'{}') ~ '[[:cntrl:]]'
        or char_length(f.value#>>'{}')>case f.key when 'email' then 254 when 'phone' then 25 when 'company' then 120 when 'siret' then 20 when 'clientType' then 20 when 'civilite' then 10 else 60 end
    ) then raise invalid_parameter_value using message='Coordonnées invalides ou trop longues.';end if;
   end if;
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
   if edit_identity is not null and edit_identity<>'{}'::jsonb then
    pre:=btrim(coalesce(edit_identity->>'firstName',old_pre,''));
    nom:=btrim(coalesce(edit_identity->>'lastName',old_nom,''));
    next_email:=case when edit_identity ? 'email' then nullif(lower(btrim(edit_identity->>'email')),'') else rec.email end;
    next_phone:=case when edit_identity ? 'phone' then nullif(btrim(edit_identity->>'phone'),'') else rec.telephone end;
    next_contact:=case when edit_identity ?| array['firstName','lastName'] then coalesce(nullif(btrim(concat_ws(' ',pre,nom)),''),next_email,next_phone,'Prospect sans nom') else rec.contact end;
    if edit_identity ?| array['firstName','lastName'] and pre='' and nom='' and rec.statut<>'prospect' then
      raise invalid_parameter_value using message='Renseigne au moins un prénom ou un nom.';end if;
    if next_email is distinct from rec.email and email_locked then
      raise exception using errcode='22023',message='Cet e-mail est lié à un compte, un devis envoyé ou un paiement. Il ne peut pas être remplacé ici.';
    end if;
    if edit_identity ? 'email' and ((next_email is null and rec.statut<>'prospect') or (next_email is not null and next_email !~ '^[^[:space:]<>@]+@[^[:space:]<>@]+[.][^[:space:]<>@]+$')) then
      raise invalid_parameter_value using message='Renseigne une adresse e-mail valide.';end if;
    if edit_identity ? 'phone' and next_phone is not null and (next_phone !~ '^[+]?[0-9 .()-]{8,24}$' or length(regexp_replace(next_phone,'[^0-9]','','g')) not between 9 and 15) then
      raise invalid_parameter_value using message='Le numéro de téléphone est invalide.';end if;
    if edit_identity ? 'siret' and btrim(edit_identity->>'siret')<>'' and regexp_replace(edit_identity->>'siret','[[:space:]]','','g') !~ '^[0-9]{14}$' then
      raise invalid_parameter_value using message='Le SIRET doit contenir 14 chiffres.';end if;
    if edit_identity ? 'clientType' and edit_identity->>'clientType' not in ('','particulier','professionnel') then
      raise invalid_parameter_value using message='Type de client invalide.';end if;
    if edit_identity ? 'civilite' and edit_identity->>'civilite' not in ('','monsieur','madame','neutre') then
      raise invalid_parameter_value using message='Civilité invalide.';end if;
    next_details:=coalesce(rec.details,'{}'::jsonb);
    if edit_identity ?| array['firstName','lastName'] then
      salut:=next_details->>'_meca_devis_formule_appel';
      if old_nom<>'' and lower(right(coalesce(salut,''),length(old_nom)+1))=' '||lower(old_nom) and old_nom is distinct from nom then
       next_details:=jsonb_set(next_details,'{_meca_devis_formule_appel}',to_jsonb(btrim(left(salut,length(salut)-length(old_nom))||nom)),true);
      end if;
      next_details:=next_details||jsonb_build_object('firstName',pre,'lastName',nom);
    end if;
    if edit_identity ? 'clientType' then next_details:=next_details||jsonb_build_object('clientType',edit_identity->>'clientType'); end if;
    if edit_identity ? 'civilite' then
     next_details:=(next_details-'_meca_devis_formule_appel')||jsonb_build_object('civilite',edit_identity->>'civilite');
     if edit_identity->>'civilite' in ('monsieur','madame') and nom<>'' then
      next_details:=next_details||jsonb_build_object('_meca_devis_formule_appel',initcap(edit_identity->>'civilite')||' '||nom);
     end if;
    end if;
    if edit_identity ? 'company' then next_details:=next_details||jsonb_build_object('company',btrim(edit_identity->>'company'));end if;
    if edit_identity ? 'siret' then next_details:=next_details||jsonb_build_object('siretContact',regexp_replace(edit_identity->>'siret','[[:space:]]','','g'));end if;
    if coalesce(quote_pending,false) and next_email is distinct from rec.email then
      -- Preserve the sent document and delivery evidence; never forward or send from an identity edit.
      perform 1 from mecascope_interne.devis_courriels q
       where q.dossier_id=rec.id and q.version=coalesce(rec.devis_version,1) and q.resend_id::text=rec.devis_email_resend_id;
      if rec.devis_email_envoye_le is not null and not found then
        perform public.meca_devis_courriel_archive_v2(rec.devis_email_resend_id::uuid,rec.id,coalesce(rec.devis_version,1),
          'Devis Mécascope',rec.proposition_texte,rec.devis_email_envoye_le,rec.offre,rec.devis_total_personnalise_centimes);
      end if;
      insert into mecascope_interne.devis_destinataires_rectifies(dossier_id,version,ancien_email,envoye_le,delivre_le,resend_id)
        values(rec.id,coalesce(rec.devis_version,1),rec.email,rec.devis_email_envoye_le,rec.devis_email_delivre_le,rec.devis_email_resend_id);
      if jsonb_typeof(next_details->'_meca_devis_options_vehicule')='array' then
        next_details:=next_details||jsonb_build_object('_meca_brouillon_options_vehicule',
          (select coalesce(jsonb_agg(case jsonb_typeof(x) when 'object' then x->'id' else x end),'[]'::jsonb)
           from jsonb_array_elements(next_details->'_meca_devis_options_vehicule') x
           where (jsonb_typeof(x)='object' and x ? 'id') or jsonb_typeof(x)='string'));
      end if;
      next_details:=next_details-array['_meca_ordre_mission','_meca_devis_interactif','_meca_devis_options_vehicule',
         '_meca_devis_options_vehicule_acceptees','_meca_devis_taux_vehicule','_meca_devis_cgv_version','_meca_devis_cgv_sha256'];
      update public.meca_demandes_unitaires set contact=next_contact,email=next_email,telephone=next_phone,
        details=next_details,modifie_le=now(),statut='deposee',jeton_hash=null,devis_retractation_lien_hash=null,
        devis_version=coalesce(rec.devis_version,1)+1,proposition_texte=null,devis_envoye_le=null,
        devis_email_envoye_le=null,devis_email_resend_id=null,devis_email_delivre_le=null,devis_email_delivre_confirme=false,
        devis_email_delivre_verifie_le=null,devis_email_ouverture_detectee_le=null,devis_page_consultee_le=null,devis_page_consultations=0,
        revision_demandee_le=null,revision_demande_details=null,devis_total_personnalise_centimes=null,devis_acompte_personnalise_centimes=null
        where id=p_id returning * into rec;
      identity_changed:=true; quote_reset:=true;quote_pending:=false;
    end if;
    if next_contact is distinct from rec.contact or next_email is distinct from rec.email or next_phone is distinct from rec.telephone or next_details is distinct from rec.details then
      update public.meca_demandes_unitaires set contact=next_contact,email=next_email,telephone=next_phone,details=next_details,modifie_le=now()
      where id=p_id returning * into rec;
      identity_changed:=true;
    end if;
    old_pre:=pre;old_nom:=nom;
   end if;
   -- Older open tabs submit the full preferences object without this field.
   -- Preserve it unless the new editor explicitly sends an empty street.
   if not (p_data ? 'street') and stored ? 'street' then
     p_data:=p_data||jsonb_build_object('street',stored->>'street');
   elsif p_data ? 'street' then
     if btrim(p_data->>'street')='' then p_data:=p_data-'street';
     else p_data:=jsonb_set(p_data,'{street}',to_jsonb(btrim(p_data->>'street'))); end if;
   end if;
   if p_data is distinct from stored or identity_changed then
     insert into mecascope_interne.preferences_contact_dossier(scope,dossier_id,unitaire_id,pro_id,passif_id,champs,version)
     values(p_scope,p_id,case when p_scope='unit' then p_id end,case when p_scope='pro' then p_id end,
       case when p_scope='passive' then p_id end,p_data,rev+1)
     on conflict(scope,dossier_id) do update set champs=excluded.champs,version=excluded.version,modifie_le=now()
     returning champs,version,modifie_le into stored,rev,changed_at;
   end if;
 end if;
 if p_scope='unit' then
  identity:=jsonb_build_object('firstName',old_pre,'lastName',old_nom,'displayName',rec.contact,'email',rec.email,'phone',rec.telephone,
    'clientType',coalesce(rec.details->>'clientType',''),'company',coalesce(rec.details->>'company',''),'siret',coalesce(rec.details->>'siretContact',''),
    'civilite',case when lower(coalesce(rec.details->>'civilite','')) in ('monsieur','madame','neutre') then lower(rec.details->>'civilite') else '' end,
    'emailLocked',email_locked,'emailResetsQuote',coalesce(quote_pending,false),'quoteReset',quote_reset);
 end if;
 return jsonb_build_object('data',stored,'version',rev,'updated_at',changed_at,'identity',identity);

end;
$body$;
revoke all on function public.meca_admin_preferences_dossier(text,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.meca_admin_preferences_dossier(text,uuid,jsonb,integer) to authenticated;
