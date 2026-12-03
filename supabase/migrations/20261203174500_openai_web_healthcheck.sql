-- Optional operator-issued, single-use credential for a fixed synthetic health check.
create table if not exists mecascope_interne.openai_probe_ticket (
  empreinte text primary key check (empreinte ~ '^[0-9a-f]{64}$'),
  expire_le timestamp with time zone not null
);
alter table mecascope_interne.openai_probe_ticket enable row level security;
revoke all on mecascope_interne.openai_probe_ticket from public, anon, authenticated;
create or replace function public.meca_openai_probe_utiliser(p_empreinte text)
returns boolean language sql security definer set search_path = '' as $$
  with accepted as (
    delete from mecascope_interne.openai_probe_ticket
    where empreinte=p_empreinte and expire_le>pg_catalog.now()
    returning 1
  ) select exists (select 1 from accepted);
$$;
revoke all on function public.meca_openai_probe_utiliser(text) from public, anon, authenticated;
grant execute on function public.meca_openai_probe_utiliser(text) to service_role;
