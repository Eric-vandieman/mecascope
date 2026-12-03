-- Optional verified facts for the customer proposal; closed by existing table grants/RLS.
alter table public.meca_clients_passifs
 add column if not exists proposition_details jsonb;
