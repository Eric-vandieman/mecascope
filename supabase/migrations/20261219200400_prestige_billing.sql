create table public.meca_prestige_billing_customers (
 owner_id uuid primary key references public.meca_prestige_members(user_id) on delete restrict,
 stripe_customer text not null unique check (stripe_customer ~ '^cus_'),
 created_at timestamptz not null default now()
);
create table public.meca_prestige_payments (
 id uuid primary key references public.meca_prestige_concierge(id) on delete restrict,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete restrict,
 amount integer not null check(amount between 50 and 99999999),
 label text not null,
 attempt uuid not null default gen_random_uuid(),
 attempted_at timestamptz not null default now(),
 stripe_session text unique,
 stripe_payment_intent text unique,
 status text not null default 'pending' check(status in ('pending','paid','failed','refunded','review')),
 paid_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.meca_prestige_billing_customers enable row level security;
alter table public.meca_prestige_payments enable row level security;
revoke all on public.meca_prestige_billing_customers,public.meca_prestige_payments from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_billing_customers,public.meca_prestige_payments to service_role;
-- Serialize publication/closure of a quote with creation of its payment record.
create function public.meca_prestige_check_payment_quote() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare q record; w record;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text,0));
 select owner_id,status,service_key into q from public.meca_prestige_concierge where id=new.id;
 select stage,quote into w from public.meca_prestige_work where id=new.id;
 if q.owner_id is distinct from new.owner_id or q.status='closed' or q.service_key='wallet_open'
   or w.stage is distinct from 'client_wait'
   or w.quote->>'payment_confirmed' is distinct from 'true'
   or w.quote->>'payment_amount' is distinct from new.amount::text then
  raise exception 'Payment quote was not confirmed or changed';
 end if;
 return new;
end $$;
create trigger meca_prestige_payment_quote_guard before insert on public.meca_prestige_payments for each row execute function public.meca_prestige_check_payment_quote();
create function public.meca_prestige_guard_quote_change() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare p record;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text,0));
 select status,amount into p from public.meca_prestige_payments where id=new.id;
 if p.status in ('pending','failed') and (new.stage is distinct from 'client_wait' or new.quote->>'payment_confirmed' is distinct from 'true' or new.quote->>'payment_amount' is distinct from p.amount::text) then
  raise exception 'A payment is pending for this quote';
 end if;
 return new;
end $$;
create trigger meca_prestige_work_payment_guard before insert or update on public.meca_prestige_work for each row execute function public.meca_prestige_guard_quote_change();
create function public.meca_prestige_guard_payment_closure() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text,0));
 if new.status='closed' and exists(select 1 from public.meca_prestige_payments where id=new.id and status in ('pending','failed')) then
  raise exception 'A payment is pending for this mission';
 end if;
 return new;
end $$;
create trigger meca_prestige_order_payment_guard before update of status on public.meca_prestige_concierge for each row execute function public.meca_prestige_guard_payment_closure();
revoke all on function public.meca_prestige_check_payment_quote(),public.meca_prestige_guard_quote_change(),public.meca_prestige_guard_payment_closure() from public,anon,authenticated;
grant execute on function public.meca_prestige_check_payment_quote(),public.meca_prestige_guard_quote_change(),public.meca_prestige_guard_payment_closure() to service_role;
