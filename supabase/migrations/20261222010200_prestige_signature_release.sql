create or replace function public.meca_prestige_signature_release(p_id uuid,p_session text,p_attempt uuid) returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(191227,3);
 if not exists(select 1 from meca_prestige_concierge where id=p_id and status='closed') then return false; end if;
 if not exists(select 1 from meca_prestige_payments where id=p_id and stripe_session=p_session and attempt=p_attempt and status in ('pending','failed') for update) then return false; end if;
 update meca_prestige_signature_contracts set status='ended',updated_at=now() where request_id=p_id and status='reserved';
 return found;
end $$;
revoke all on function public.meca_prestige_signature_release(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.meca_prestige_signature_release(uuid,text,uuid) to service_role;