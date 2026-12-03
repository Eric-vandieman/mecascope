-- Hard daily limit; persistent across all application functions.
create table if not exists mecascope_interne.openai_web_budget (
  jour date primary key,
  appels integer not null check (appels between 1 and 30)
);
alter table mecascope_interne.openai_web_budget enable row level security;
revoke all on mecascope_interne.openai_web_budget from public, anon, authenticated;
create or replace function public.meca_openai_web_reserver()
returns boolean language sql security definer set search_path = '' as $$
  with reservation as (
    insert into mecascope_interne.openai_web_budget as budget (jour,appels)
    values ((pg_catalog.now() at time zone 'UTC')::date,1)
    on conflict (jour) do update set appels=budget.appels+1 where budget.appels<30
    returning 1
  )
  select exists (select 1 from reservation);
$$;
revoke all on function public.meca_openai_web_reserver() from public, anon, authenticated;
grant execute on function public.meca_openai_web_reserver() to service_role;
