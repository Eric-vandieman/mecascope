-- Mention administrative explicite. Ne modifie ni le paiement ni le lien client.
alter table public.meca_clients_passifs
 add column if not exists offre_refusee_le timestamptz;
notify pgrst, 'reload schema';
