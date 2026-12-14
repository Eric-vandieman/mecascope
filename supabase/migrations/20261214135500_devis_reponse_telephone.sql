create or replace function mecascope_interne.proteger_devis_facture()
returns trigger language plpgsql security definer set search_path='' as $$
declare d record; phone jsonb;
begin
 if TG_TABLE_NAME='meca_demandes_unitaires' then
  phone:=old.details->'_meca_devis_reponse_telephone';
  if phone->'version'=to_jsonb(old.devis_version) and phone->>'decision'=old.devis_decision and
    (new.devis_version=old.devis_version and (new.details->'_meca_devis_reponse_telephone' is distinct from phone or new.devis_decision is distinct from old.devis_decision)
     or new.devis_version is distinct from old.devis_version and old.devis_decision='accepte')
   then raise unique_violation using message='La décision téléphonique enregistrée ne peut pas être remplacée par ce changement.'; end if;
  if new.details->'_meca_devis_reponse_telephone' is distinct from phone and exists(
   select 1 from public.meca_factures_directes f where f.dossier_id=new.id and f.inspection_etape is null and f.statut<>'void'
  ) then raise unique_violation using message='Une facture est déjà engagée pour ce dossier.'; end if;
  if new.details->>'_meca_devis_interactif'='true' and new.statut='devis_envoye' and
   (old.details->>'_meca_devis_interactif' is distinct from 'true' or old.devis_version is distinct from new.devis_version) and exists(
    select 1 from public.meca_factures_directes f where f.dossier_id=new.id and f.inspection_etape is null
    and f.statut in ('preparation','open','paid','uncollectible')
   ) then raise unique_violation using message='Une facture est déjà engagée pour ce dossier.';end if;
  return new;
 end if;
 select id,details,statut,devis_decision,devis_version,devis_envoye_le,initial_paid_at,solde_paid_at,initial_session,solde_session,empreinte_statut,empreinte_payment_intent into d from public.meca_demandes_unitaires where id=new.dossier_id for update;
 if new.inspection_etape is not null then
  if new.inspection_etape='solde' and not exists(
   select 1 from public.meca_factures_directes f
    where f.dossier_id=new.dossier_id and f.inspection_etape='acompte' and f.statut='paid'
    and f.inspection_total_centimes=new.inspection_total_centimes and f.inspection_lieu=new.inspection_lieu
  ) then raise check_violation using message='L’acompte correspondant doit être réglé avant le solde.';end if;
  return new;
 end if;
 phone:=d.details->'_meca_devis_reponse_telephone';
 if phone->'version'=to_jsonb(d.devis_version) and phone->>'decision'=d.devis_decision then
  if d.devis_decision='accepte' and d.details->>'_meca_intake_kind' is distinct from 'vehicle'
   and new.vehicule_etape is null and d.devis_envoye_le is not null
   and d.initial_paid_at is null and d.solde_paid_at is null and d.initial_session is null and d.solde_session is null
   and d.empreinte_statut is null and d.empreinte_payment_intent is null
   and phone->'montant_centimes'=to_jsonb(new.montant_centimes)
   and not exists(select 1 from public.meca_factures_directes f where f.dossier_id=new.dossier_id
    and f.inspection_etape is null and f.statut<>'void') then return new; end if;
  raise unique_violation using message='La facture ne correspond pas à un accord téléphonique disponible.';
 end if;
 if d.details->>'_meca_devis_interactif'='true' and d.devis_decision is distinct from 'refuse' and
   (new.vehicule_etape is distinct from 'vehicule_solde') then
  raise unique_violation using message='Un devis interactif est déjà engagé pour ce dossier.';
 end if;
 return new;
end $$;
