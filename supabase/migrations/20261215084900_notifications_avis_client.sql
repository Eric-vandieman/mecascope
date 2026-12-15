-- Les nouveaux avis restent privés. Comme les autres événements transactionnels
-- ajoutés, le Push est activé uniquement sur choix explicite de l'administrateur.
create or replace function public.meca_push_types_transactionnels_nouveaux()
returns text[] language sql immutable set search_path='' as $f$
 select array['passif_correspondance','passif_paiement','web_paiement','humaine_empreinte',
  'humaine_capture','humaine_annulation','avis_client']::text[];
$f$;

create function mecascope_interne.meca_push_on_avis_client()
returns trigger language plpgsql security definer set search_path='' as $f$
begin
 perform public.meca_push_enqueue(
  'avis:facturation:'||new.facture_id, 'avis_client', 'unitaire', new.dossier_id,
  'Avis de satisfaction', 'Un client a soumis son avis. Consultez le dossier dans l’administration.'
 );
 return new;
end
$f$;
revoke all on function mecascope_interne.meca_push_on_avis_client() from public,anon,authenticated;

create trigger meca_push_nouvel_avis_client
after insert on public.meca_avis_facturation
for each row execute function mecascope_interne.meca_push_on_avis_client();
