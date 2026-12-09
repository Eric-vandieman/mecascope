alter table public.meca_factures_directes
 add column inspection_etape text,
 add column inspection_total_centimes integer,
 add column inspection_lieu text,
 add column inspection_fin_confirmee_le timestamptz,
 add constraint meca_factures_inspection_coherence check (
   (inspection_etape is null and inspection_total_centimes is null and inspection_lieu is null and inspection_fin_confirmee_le is null)
   or (
     inspection_etape is not null and inspection_etape in ('acompte','solde') and vehicule_etape is null
     and inspection_total_centimes is not null and inspection_total_centimes between 34900 and 99999999
     and inspection_lieu is not null and char_length(inspection_lieu) between 2 and 120
     and montant_centimes=case when inspection_etape='acompte' then (inspection_total_centimes::bigint*70+50)/100
                               else inspection_total_centimes-(inspection_total_centimes::bigint*70+50)/100 end
     and (inspection_etape='solde')=(inspection_fin_confirmee_le is not null)
   )
 );
create unique index meca_factures_hors_inspection_ouverte on public.meca_factures_directes(dossier_id)
 where statut in ('preparation','open') and inspection_etape is null;
drop index public.meca_factures_directes_seule_ouverte;
create unique index meca_factures_inspection_etape_unique on public.meca_factures_directes(dossier_id,inspection_etape)
 where inspection_etape is not null and statut not in ('void','uncollectible');

create or replace function mecascope_interne.proteger_devis_facture()
returns trigger language plpgsql security definer set search_path='' as $$
declare d record;
begin
 if TG_TABLE_NAME='meca_demandes_unitaires' then
  if new.details->>'_meca_devis_interactif'='true' and new.statut='devis_envoye' and
   (old.details->>'_meca_devis_interactif' is distinct from 'true' or old.devis_version is distinct from new.devis_version) and exists(
    select 1 from public.meca_factures_directes f where f.dossier_id=new.id and f.inspection_etape is null
    and f.statut in ('preparation','open','paid','uncollectible')
   ) then raise unique_violation using message='Une facture est déjà engagée pour ce dossier.';end if;
  return new;
 end if;
 select id,details,statut,devis_decision into d from public.meca_demandes_unitaires where id=new.dossier_id for update;
 if new.inspection_etape is not null then
  if new.inspection_etape='solde' and not exists(
   select 1 from public.meca_factures_directes f
    where f.dossier_id=new.dossier_id and f.inspection_etape='acompte' and f.statut='paid'
    and f.inspection_total_centimes=new.inspection_total_centimes and f.inspection_lieu=new.inspection_lieu
  ) then raise check_violation using message='L’acompte correspondant doit être réglé avant le solde.';end if;
  return new;
 end if;
 if d.details->>'_meca_devis_interactif'='true' and d.devis_decision is distinct from 'refuse' and
   (new.vehicule_etape is distinct from 'vehicule_solde') then
  raise unique_violation using message='Un devis interactif est déjà engagé pour ce dossier.';
 end if;
 return new;
end $$;
