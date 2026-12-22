alter table public.meca_prestige_directory add column if not exists paid_until timestamptz;
create table if not exists public.meca_prestige_signature_contracts (
 request_id uuid primary key references public.meca_prestige_concierge(id), owner_id uuid not null,
 status text not null check(status in ('reserved','active','ended','review')), vehicles jsonb not null, amount integer not null check(amount>=50), created_at timestamptz not null default now(), started_at timestamptz, ends_at timestamptz, updated_at timestamptz not null default now());
alter table public.meca_prestige_signature_contracts enable row level security;
revoke all on public.meca_prestige_signature_contracts from public, anon, authenticated;
grant select,insert,update on public.meca_prestige_signature_contracts to service_role;
create or replace function public.meca_prestige_signature_reserve(p_id uuid,p_owner uuid,p_amount integer) returns boolean language plpgsql set search_path=public,pg_temp as $$
declare q meca_prestige_concierge%rowtype; existing meca_prestige_signature_contracts%rowtype; v jsonb; vid uuid; begin
 perform pg_advisory_xact_lock(191227,3);
 select * into q from meca_prestige_concierge where id=p_id and owner_id=p_owner and service_key='signature';
 if not found or not exists(select 1 from meca_prestige_members where user_id=p_owner and status='approved') then return false; end if;
 select * into existing from meca_prestige_signature_contracts where request_id=p_id;
 if found then return existing.status='reserved' and existing.amount=p_amount and existing.owner_id=p_owner; end if;
 if (select count(*) from meca_prestige_signature_contracts where status in ('reserved','review') or (status='active' and ends_at>now()))>=3 then return false; end if;
 if exists(select 1 from meca_prestige_signature_contracts where owner_id=p_owner and (status in ('reserved','review') or (status='active' and ends_at>now()))) then return false; end if;
 if jsonb_typeof(q.details->'vehicles') is distinct from 'array' or jsonb_array_length(q.details->'vehicles') not between 1 and 3 then return false; end if;
 for v in select value from jsonb_array_elements(q.details->'vehicles') loop
 if coalesce(v->>'garageId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 vid:=(v->>'garageId')::uuid;
 if not exists(select 1 from meca_prestige_cars where id=vid and owner_id=p_owner and ownership_verified_at is not null and ownership_ended_at is null and status<>'withdrawn') then return false; end if;
 end loop;
 insert into meca_prestige_signature_contracts(request_id,owner_id,status,vehicles,amount) values(p_id,p_owner,'reserved',q.details->'vehicles',p_amount); return true;
end $$;
revoke all on function public.meca_prestige_signature_reserve(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.meca_prestige_signature_reserve(uuid,uuid,integer) to service_role;
create or replace function public.meca_prestige_signature_payment_sync() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='paid' then
 update meca_prestige_signature_contracts set status=case when exists(select 1 from meca_prestige_members where user_id=new.owner_id and status='approved') then 'active' else 'review' end, started_at=coalesce(new.paid_at,now()),ends_at=coalesce(new.paid_at,now())+interval '1 year',updated_at=now() where request_id=new.id and owner_id=new.owner_id and amount=new.amount and status='reserved';
 elsif new.status in ('refunded','review') then
 update meca_prestige_signature_contracts set status=case when new.status='refunded' then 'ended' else 'review' end,updated_at=now() where request_id=new.id and owner_id=new.owner_id and status in ('reserved','active','review');
 end if;
 return new;
end $$;
revoke all on function public.meca_prestige_signature_payment_sync() from public,anon,authenticated;
create trigger meca_signature_payment_sync after insert or update of status on public.meca_prestige_payments for each row execute function public.meca_prestige_signature_payment_sync();