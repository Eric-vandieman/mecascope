-- Uncollectible Stripe invoices can still be paid. A replacement is only safe after voiding.
create unique index meca_factures_inspection_non_annulee
 on public.meca_factures_directes(dossier_id,inspection_etape)
 where inspection_etape is not null and statut <> 'void';
drop index public.meca_factures_inspection_etape_unique;
