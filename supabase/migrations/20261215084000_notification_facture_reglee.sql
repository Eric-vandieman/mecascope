-- Les factures directes partageant les préférences des encaissements/soldes
-- utilisent la même file durable et la même clé de déduplication par facture.
-- Aucun rattrapage : seules les transitions intervenues après installation notifient.
create or replace function public.meca_push_on_direct_invoice_paid()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 perform public.meca_push_enqueue(
   'paiement:facture-directe:' || new.id,'solde_regle','unitaire',new.dossier_id,
   'Facture ' || coalesce(nullif(new.reference_mensuelle,''),nullif(new.numero_stripe,''),'Mécascope'),
   'Un règlement de facture est confirmé. Ouvrez l’onglet Facture pour consulter le dossier.'
 );
 return new;
end
$$;

revoke all on function public.meca_push_on_direct_invoice_paid() from public, anon, authenticated;

create trigger meca_push_direct_invoice_paid
after update of statut on public.meca_factures_directes
for each row
when (
 old.statut is distinct from new.statut and new.statut = 'paid'
 and new.regle_le is not null
 and new.stripe_invoice_id is not null
)
execute function public.meca_push_on_direct_invoice_paid();
