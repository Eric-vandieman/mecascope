alter table public.meca_avis_facturation
 alter column facture_id drop not null,
 add column passif_id uuid unique references public.meca_clients_passifs(id) on delete cascade,
 add constraint meca_avis_source_paiement_unique check (num_nonnulls(facture_id,passif_id)=1);

create or replace function mecascope_interne.meca_push_on_avis_client()
returns trigger language plpgsql security definer set search_path='' as $f$
begin
 perform public.meca_push_enqueue(
  'avis:facturation:'||coalesce(new.facture_id,new.passif_id), 'avis_client', 'unitaire', new.dossier_id,
  'Avis de satisfaction', 'Un client a soumis son avis. Consultez le dossier dans l’administration.'
 );
 return new;
end
$f$;
